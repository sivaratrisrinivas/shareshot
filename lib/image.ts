/**
 * Normalise an uploaded photo before it goes to a vision provider.
 *
 * Phone cameras produce 3-12 MB JPEGs. Two reasons to resize here:
 *   1. The vision APIs cap request size (Claude: 10 MB base64 per image), and a
 *      12 MP photo is ~10 MB once base64-encoded, so raw uploads get rejected.
 *   2. Image tokens scale with dimensions. At 1568px the image costs ~1,564
 *      tokens; at 8000px it would cost far more for no accuracy gain on a
 *      product shot.
 *
 * 1024px long edge keeps a product label legible while staying cheap and well
 * under every limit. Quality 82 keeps JPEG artifacts away from fine print.
 *
 * SERVER ONLY (sharp is a native module).
 */
import sharp from "sharp";

export const MAX_EDGE = 1024;

export type NormalisedImage = {
  base64: string;
  mediaType: "image/jpeg" | "image/png" | "image/webp";
  /** Dimensions and size actually sent, for the kill-check log. */
  width: number;
  height: number;
  bytes: number;
};

/** Snap to a media type the providers accept, from a declared MIME or magic bytes. */
export function sniffMediaType(
  declared: string | undefined,
  buf: Buffer
): "image/jpeg" | "image/png" | "image/webp" | null {
  const d = (declared ?? "").toLowerCase();
  if (d.includes("jpeg") || d.includes("jpg")) return "image/jpeg";
  if (d.includes("png")) return "image/png";
  if (d.includes("webp")) return "image/webp";

  // Magic bytes fallback.
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8) return "image/jpeg";
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return "image/png";
  if (buf.length > 12 && buf.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  return null;
}

/**
 * Resize to MAX_EDGE on the long edge and re-encode as JPEG. Transparent PNGs
 * are flattened onto white so logos do not arrive as black boxes.
 */
export async function normaliseImage(buf: Buffer): Promise<NormalisedImage> {
  const pipeline = sharp(buf, { failOn: "none" })
    .rotate() // honour EXIF orientation from phone cameras
    .resize({
      width: MAX_EDGE,
      height: MAX_EDGE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 82, mozjpeg: true });

  const out = await pipeline.toBuffer({ resolveWithObject: true });

  return {
    base64: out.data.toString("base64"),
    mediaType: "image/jpeg",
    width: out.info.width,
    height: out.info.height,
    bytes: out.data.length,
  };
}

/**
 * POST /api/identify — one product photo in, one result card out.
 *
 * The whole server-side flow for the snap step:
 *   photo (multipart) -> downscale -> vision model -> curated-table lookup
 *                     -> live CoinGecko price + "what if" -> JSON for the card
 *
 * SERVER ONLY. The CoinGecko key and the vision key are read from process.env
 * inside lib/, never returned to the client. The photo is processed in memory
 * and never written to disk or stored.
 */

import { normaliseImage, sniffMediaType, type NormalisedImage } from "@/lib/image";
import { identifyProduct, VisionError, type Identify } from "@/lib/vision";
import { buildCard } from "@/lib/card";
import type { ApiError, Closest, IdentifyResponse } from "@/lib/result";

/** Vision retries with backoff can take a while; PNGs can be large. */
export const maxDuration = 60;

/** Largest upload we will read: a 12 MP phone JPEG is ~8 MB. */
const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;

function fail(error: string, status: number): Response {
  return Response.json({ ok: false, error } satisfies ApiError, { status });
}

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("Expected a multipart form with a 'photo' field.", 400);
  }

  const file = form.get("photo");
  if (!(file instanceof File)) {
    return fail("No photo was sent.", 400);
  }
  if (file.size === 0) {
    return fail("That photo was empty. Try again.", 400);
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return fail("That photo is too large. Try a normal camera photo.", 413);
  }

  const buf = Buffer.from(await file.arrayBuffer());
  const mediaType = sniffMediaType(file.type, buf);
  if (!mediaType) {
    return fail("That file is not a JPEG, PNG or WebP image.", 415);
  }

  // Downscale before the vision call: phone photos exceed the provider's
  // per-image limit once base64-encoded.
  let image: NormalisedImage;
  try {
    image = await normaliseImage(buf);
  } catch {
    return fail("That image could not be read. Try another photo.", 422);
  }

  // 1. Identify the brand, constrained to the curated table.
  let found: Identify;
  try {
    found = await identifyProduct(image.base64, image.mediaType);
  } catch (e) {
    if (e instanceof VisionError) {
      // A refusal or a bad photo is the user's problem to fix; a provider
      // outage is ours. Both are reported honestly rather than faked.
      const status = e.status === 422 ? 422 : 502;
      return fail(e.message, status);
    }
    return fail("The identify step failed.", 502);
  }

  // 2. Live data for the matched brand. Only ever a brand from the table.
  const card = found.match ? await buildCard(found.match) : null;

  let closest: Closest | null = null;
  if (!card && found.closest) {
    closest = {
      brand: found.closest.brand,
      company: found.closest.parentCompany,
      usTicker: found.closest.usTicker,
      xStockSymbol: found.closest.xStockSymbol,
      // The fallback card carries live data too, so the user can act on it.
      card: await buildCard(found.closest).catch(() => null),
    };
  }

  return Response.json({
    ok: true,
    brand: found.brand,
    product: found.product,
    confidence: found.confidence,
    reason: found.reason,
    card,
    closest,
  } satisfies IdentifyResponse);
}

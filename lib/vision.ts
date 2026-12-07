/**
 * The identify step: one product photo -> strict JSON, constrained to the
 * curated table in lib/tickers.ts.
 *
 * Two rules from the brief drive this file:
 *   1. The model may only ever return a brand that is in LISTED_BRANDS. It is
 *      given the table and told to pick from it; the ticker is looked up
 *      locally from the reply, so a hallucinated ticker can never reach the UI.
 *   2. It also reports a brand it *saw* even when that brand is not listed, so
 *      the honest-fallback step ("Amul isn't listed") can work.
 *
 * SERVER ONLY: reads vision API keys from process.env. Never import this from
 * a Client Component.
 */

import { LISTED_BRANDS, type ListedBrand } from "./tickers";

export type Identify = {
  /** Brand actually visible in the photo, e.g. "Amul". Free text. */
  brand: string;
  /** A product guess, e.g. "running shoes". */
  product: string;
  /**
   * The listed brand this maps to, or null when the brand in the photo is not
   * tokenized. When null, `closest` offers a same-category peer.
   */
  match: ListedBrand | null;
  /** Same-category listed peer, used by the not-tokenized fallback. */
  closest: ListedBrand | null;
  /** 0..1 model confidence in its own identification. */
  confidence: number;
  /** One short sentence from the model, shown as the reasoning line. */
  reason: string;
};

export class VisionError extends Error {
  constructor(message: string, readonly status = 502) {
    super(message);
    this.name = "VisionError";
  }
}

/** Compact table injected into the prompt: id, brand, parent, category, products. */
function tableForPrompt(): string {
  return LISTED_BRANDS.map(
    (b) =>
      `- id=${b.coingeckoId} | brand=${b.brand} | company=${b.parentCompany} | category=${b.category} | products=${b.products.join(", ")}`
  ).join("\n");
}

const SYSTEM = `You identify the company behind a product in a photo, so the user can buy its tokenized stock.

You are given a fixed catalogue of tokenized stocks. Answer with JSON only.

Rules:
1. "brand" is the brand you can actually SEE on the product (e.g. "Amul", "Nike", "Coca-Cola"). Use what is in the photo, not what you guess is popular.
2. "matched_id" must be an id from the catalogue, or null. Use null when the brand you see is NOT in the catalogue. NEVER invent an id. If the brand is clearly in the catalogue, match it.
3. "closest_id" is the catalogue id of the same category as the product, for when matched_id is null. Choose the most plausible same-category company. Must be an id from the catalogue, or null.
4. Look for the actual maker, not the retailer or the shop that sold it. A phone in a case is still the phone's maker.
5. If the photo has no identifiable branded product, set brand to "unknown", matched_id to null, closest_id to null, and confidence below 0.3.
6. confidence is your own 0..1 estimate that "brand" is correct.
7. "reason" is one short sentence (max 12 words), no markdown.

Answer with a single JSON object, nothing else:
{"brand": string, "product": string, "matched_id": string|null, "closest_id": string|null, "confidence": number, "reason": string}`;

function userPrompt(): string {
  return `Catalogue of tokenized stocks (the only ids you may use):\n${tableForPrompt()}\n\nIdentify the product in this photo.`;
}

/**
 * Parse the model's reply defensively. Models sometimes wrap JSON in prose or
 * code fences; we take the last complete {...} block and ignore everything else.
 * Reasoning text emitted before the JSON is discarded this way.
 */
function parseJson(text: string): Record<string, unknown> {
  if (!text || !text.trim()) {
    throw new VisionError("Vision model returned an empty response", 502);
  }
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : text;

  // Prefer a fenced block; otherwise scan for the last balanced object, since
  // any reasoning before it may itself contain braces.
  const starts: number[] = [];
  for (let i = 0; i < candidate.length; i++) if (candidate[i] === "{") starts.push(i);
  for (const start of starts.reverse()) {
    let depth = 0;
    for (let i = start; i < candidate.length; i++) {
      if (candidate[i] === "{") depth++;
      else if (candidate[i] === "}") {
        depth--;
        if (depth === 0) {
          const slice = candidate.slice(start, i + 1);
          try {
            const parsed = JSON.parse(slice) as Record<string, unknown>;
            // Require at least one key we expect, so a stray object is skipped.
            if ("brand" in parsed || "matched_id" in parsed) return parsed;
          } catch {
            /* keep scanning */
          }
          break;
        }
      }
    }
  }
  throw new VisionError(
    `Vision model did not return JSON: ${text.slice(0, 160)}`,
    502
  );
}

/** Look up an id in the table. Returns null for anything not in the table. */
function listedById(raw: unknown): ListedBrand | null {
  if (typeof raw !== "string") return null;
  const id = raw.trim().toLowerCase();
  if (!id || id === "null" || id === "none") return null;
  return LISTED_BRANDS.find((b) => b.coingeckoId === id) ?? null;
}

/** Turn a raw model reply into a validated Identify, with ids resolved locally. */
export function toIdentify(raw: Record<string, unknown>): Identify {
  const match = listedById(raw.matched_id);
  let closest = listedById(raw.closest_id);
  // A closest that equals the match is not a fallback.
  if (closest && match && closest.coingeckoId === match.coingeckoId) closest = null;

  const conf = typeof raw.confidence === "number" ? raw.confidence : Number(raw.confidence);

  return {
    brand: typeof raw.brand === "string" && raw.brand.trim() ? raw.brand.trim() : "unknown",
    product: typeof raw.product === "string" ? raw.product.trim() : "",
    match,
    closest,
    confidence: Number.isFinite(conf) ? Math.min(1, Math.max(0, conf)) : 0,
    reason: typeof raw.reason === "string" ? raw.reason.trim().slice(0, 120) : "",
  };
}

/* -------------------------------------------------------------------------- */
/* Providers                                                                   */
/* -------------------------------------------------------------------------- */

type Provider = "anthropic" | "google";

function provider(): Provider {
  const p = (process.env.VISION_PROVIDER ?? "anthropic").toLowerCase();
  return p === "google" || p === "gemini" ? "google" : "anthropic";
}

export function visionModel(): string {
  if (process.env.VISION_MODEL) return process.env.VISION_MODEL;
  return provider() === "google" ? "gemini-4-hydrogen" : "claude-haiku-5-5";
}

async function callAnthropic(imageBase64: string, mediaType: string): Promise<string> {
  const key = process.env.VISION_API_KEY;
  if (!key) throw new VisionError("VISION_API_KEY is not set", 500);

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: visionModel(),
      max_tokens: 1024,
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: { type: "base64", media_type: mediaType, data: imageBase64 },
            },
            { type: "text", text: userPrompt() },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new VisionError(
      `Vision provider ${res.status}: ${body.slice(0, 200)}`,
      res.status
    );
  }
  const data = (await res.json()) as {
    stop_reason?: string;
    stop_details?: { category?: string } | null;
    content?: Array<{ type: string; text?: string }>;
  };
  // A refusal returns HTTP 200 with no usable content; surface it clearly.
  if (data.stop_reason === "refusal") {
    throw new VisionError(
      `Vision model declined this image (${data.stop_details?.category ?? "unknown"})`,
      422
    );
  }
  const text = (data.content ?? [])
    .filter((b) => b.type === "text")
    .map((b) => b.text ?? "")
    .join("");
  if (!text) throw new VisionError("Vision provider returned no text", 502);
  return text;
}

/**
 * Google Gemini (generateContent). The key travels as a query parameter, which
 * is Google's documented scheme; it stays server-side because this function
 * never runs on the client.
 */
async function callGoogle(imageBase64: string, mediaType: string): Promise<string> {
  const key = process.env.VISION_API_KEY;
  if (!key) throw new VisionError("VISION_API_KEY is not set", 500);

  const model = visionModel();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [
        {
          role: "user",
          parts: [
            { inline_data: { mime_type: mediaType, data: imageBase64 } },
            { text: userPrompt() },
          ],
        },
      ],
      generationConfig: { responseMimeType: "application/json", maxOutputTokens: 512 },
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new VisionError(
      `Vision provider ${res.status}: ${body.slice(0, 200)}`,
      res.status
    );
  }
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = (data.candidates?.[0]?.content?.parts ?? [])
    .map((p) => p.text ?? "")
    .join("");
  if (!text) throw new VisionError("Vision provider returned no text", 502);
  return text;
}

/**
 * Identify a product from an image. `imageBase64` must be raw base64 with no
 * data: URL prefix; `mediaType` is e.g. "image/jpeg".
 *
 * Retries transient failures (429, 5xx, empty body, unparseable reply) with
 * backoff. A missing VISION_API_KEY is not retried: that is a config error.
 */
export async function identifyProduct(
  imageBase64: string,
  mediaType: string,
  attempts = 3
): Promise<Identify> {
  let lastErr: unknown = null;

  for (let i = 0; i < attempts; i++) {
    try {
      const text =
        provider() === "google"
          ? await callGoogle(imageBase64, mediaType)
          : await callAnthropic(imageBase64, mediaType);
      return toIdentify(parseJson(text));
    } catch (e) {
      lastErr = e;
      const status = e instanceof VisionError ? e.status : 0;
      // Config errors and content mistakes will not fix themselves.
      if (status === 500 || status === 401 || status === 403) throw e;
      if (i < attempts - 1) {
        await new Promise((r) => setTimeout(r, 900 * (i + 1)));
      }
    }
  }
  throw lastErr instanceof Error
    ? lastErr
    : new VisionError("Vision request failed", 502);
}

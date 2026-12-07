/**
 * GET /api/price?id=<coingeckoId> — live card data for one listed brand.
 *
 * Used by the result card to refresh its own numbers without re-running vision,
 * and by the fallback card when the user taps the suggested peer. Only ids in
 * the curated table are served, so this route can never be used to read
 * arbitrary CoinGecko coins.
 *
 * SERVER ONLY.
 */

import { buildCard } from "@/lib/card";
import { byCoingeckoId } from "@/lib/tickers";
import type { ApiError, Card } from "@/lib/result";

export const maxDuration = 30;

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id")?.trim() ?? "";
  if (!id) {
    return Response.json({ ok: false, error: "Missing 'id'." } satisfies ApiError, {
      status: 400,
    });
  }

  // Constrain to the curated table: unknown ids are a 404, not a lookup.
  const brand = byCoingeckoId(id);
  if (!brand) {
    return Response.json(
      { ok: false, error: `${id} is not in the listed-brands table.` } satisfies ApiError,
      { status: 404 }
    );
  }

  const card = await buildCard(brand);
  return Response.json({ ok: true, card } satisfies { ok: true; card: Card });
}

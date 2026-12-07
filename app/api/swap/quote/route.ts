/**
 * POST /api/swap/quote — a Jupiter quote for USDC -> one curated xStock.
 *
 * Body: { id: string, amountInr?: number }
 *
 * The client sends the curated brand id and an INR amount, never a raw mint, so
 * this route cannot be turned into a generic swap proxy. The INR amount is
 * converted with the live USDC/INR rate from CoinGecko — the same number the
 * user is looking at on the card.
 *
 * SERVER ONLY.
 */

import { getPrices } from "@/lib/coingecko";
import { USDC_MINT, getQuote, usdcToBaseUnits } from "@/lib/jupiter";
import { byCoingeckoId } from "@/lib/tickers";

export const maxDuration = 30;

/** The brief's "one tap buys Rs 50". */
const DEFAULT_AMOUNT_INR = 50;
/** Reject silly amounts rather than let them reach Jupiter. */
const MAX_AMOUNT_INR = 10_000;

export async function POST(request: Request) {
  let body: { id?: unknown; amountInr?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ ok: false, error: "Expected a JSON body." }, { status: 400 });
  }

  const id = typeof body.id === "string" ? body.id.trim() : "";
  const brand = byCoingeckoId(id);
  if (!brand) {
    return Response.json(
      { ok: false, error: `${id || "(missing id)"} is not a listed brand.` },
      { status: 404 }
    );
  }

  const amountInr =
    typeof body.amountInr === "number" && Number.isFinite(body.amountInr)
      ? body.amountInr
      : DEFAULT_AMOUNT_INR;
  if (amountInr <= 0 || amountInr > MAX_AMOUNT_INR) {
    return Response.json(
      { ok: false, error: `Amount must be between Rs 1 and Rs ${MAX_AMOUNT_INR}.` },
      { status: 400 }
    );
  }

  // Live USDC/INR, so "Rs 50" is real at the moment of the quote.
  const prices = await getPrices(["usd-coin"]);
  const usdcInr = prices["usd-coin"]?.inr;
  if (typeof usdcInr !== "number" || usdcInr <= 0) {
    return Response.json(
      { ok: false, error: "USDC/INR rate unavailable; cannot size the swap." },
      { status: 502 }
    );
  }

  const usdc = amountInr / usdcInr;
  const amountBaseUnits = usdcToBaseUnits(usdc);
  if (amountBaseUnits <= 0) {
    return Response.json(
      { ok: false, error: "That amount is too small to swap." },
      { status: 400 }
    );
  }

  let quote;
  try {
    quote = await getQuote(USDC_MINT, brand.mint, amountBaseUnits);
  } catch (e) {
    const status = e instanceof Error && "status" in e ? (e.status as number) : 502;
    return Response.json(
      { ok: false, error: "No swap route available for that amount right now." },
      { status }
    );
  }

  const outDecimals = 8; // xStocks report 8 decimals; used for display only.
  const tokensOut = Number(quote.outAmount) / 10 ** outDecimals;

  return Response.json({
    ok: true,
    quote: {
      id: brand.coingeckoId,
      brand: brand.brand,
      company: brand.parentCompany,
      xStockSymbol: brand.xStockSymbol,
      mint: brand.mint,
      amountInr,
      usdcInr,
      usdcIn: usdc,
      amountBaseUnits,
      tokensOut,
      priceImpactPct: Number(quote.priceImpactPct) * 100,
      route: quote.routePlan.map((s) => s.swapInfo?.label).filter(Boolean),
    },
  });
}

/**
 * POST /api/swap/build — turn a quote into an UNSIGNED transaction.
 *
 * Body: { id: string, amountInr?: number, userPublicKey: string }
 *
 * The route re-derives the quote itself rather than trusting a client-supplied
 * quote object: the client could otherwise hand back a quote for a different
 * mint or amount. It returns base64 the wallet signs on the device — the server
 * never sees a private key and cannot move funds on its own.
 *
 * SERVER ONLY.
 */

import { getPrices } from "@/lib/coingecko";
import {
  USDC_MINT,
  buildSwapTransaction,
  getQuote,
  usdcToBaseUnits,
} from "@/lib/jupiter";
import { byCoingeckoId } from "@/lib/tickers";

export const maxDuration = 45;

/** The brief's "one tap buys Rs 50". */
const DEFAULT_AMOUNT_INR = 50;

/** A Solana pubkey is 32 bytes of base58: 32-44 chars, no ambiguous chars. */
function looksLikePubkey(s: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
}

export async function POST(request: Request) {
  let body: { id?: unknown; amountInr?: unknown; userPublicKey?: unknown };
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

  const userPublicKey =
    typeof body.userPublicKey === "string" ? body.userPublicKey.trim() : "";
  if (!looksLikePubkey(userPublicKey)) {
    return Response.json(
      { ok: false, error: "A valid wallet public key is required." },
      { status: 400 }
    );
  }

  const amountInr =
    typeof body.amountInr === "number" &&
    Number.isFinite(body.amountInr) &&
    body.amountInr > 0
      ? body.amountInr
      : DEFAULT_AMOUNT_INR;

  const prices = await getPrices(["usd-coin"]);
  const usdcInr = prices["usd-coin"]?.inr;
  if (typeof usdcInr !== "number" || usdcInr <= 0) {
    return Response.json(
      { ok: false, error: "USDC/INR rate unavailable; cannot size the swap." },
      { status: 502 }
    );
  }

  const amountBaseUnits = usdcToBaseUnits(amountInr / usdcInr);
  if (amountBaseUnits <= 0) {
    return Response.json(
      { ok: false, error: "That amount is too small to swap." },
      { status: 400 }
    );
  }

  try {
    const quote = await getQuote(USDC_MINT, brand.mint, amountBaseUnits);
    const tx = await buildSwapTransaction(quote, userPublicKey);
    return Response.json({
      ok: true,
      swapTransaction: tx.swapTransaction,
      lastValidBlockHeight: tx.lastValidBlockHeight ?? null,
      outAmount: quote.outAmount,
      priceImpactPct: Number(quote.priceImpactPct) * 100,
    });
  } catch (e) {
    const status = e instanceof Error && "status" in e ? (e.status as number) : 502;
    return Response.json(
      { ok: false, error: "Could not build the swap transaction." },
      { status }
    );
  }
}

/**
 * POST /api/swap/build — turn a quote into an UNSIGNED transaction.
 *
 * Body: { id: string, amountInr?: number, input?: "SOL" | "USDC",
 *         userPublicKey: string }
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
  DEFAULT_SWAP_INPUT,
  SWAP_INPUTS,
  buildSwapTransaction,
  getQuote,
  inrToBaseUnits,
  isSwapInput,
  type SwapInput,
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
  let body: {
    id?: unknown;
    amountInr?: unknown;
    input?: unknown;
    userPublicKey?: unknown;
  };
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

  if (body.input !== undefined && !isSwapInput(body.input)) {
    return Response.json(
      { ok: false, error: 'input must be "SOL" or "USDC".' },
      { status: 400 }
    );
  }
  const input: SwapInput = isSwapInput(body.input) ? body.input : DEFAULT_SWAP_INPUT;
  const spec = SWAP_INPUTS[input];

  const amountInr =
    typeof body.amountInr === "number" &&
    Number.isFinite(body.amountInr) &&
    body.amountInr > 0
      ? body.amountInr
      : DEFAULT_AMOUNT_INR;

  const prices = await getPrices([spec.coingeckoId]);
  const inrPerToken = prices[spec.coingeckoId]?.inr;
  const sized = inrToBaseUnits(amountInr, input, inrPerToken);
  if (!sized) {
    return Response.json(
      {
        ok: false,
        error:
          typeof inrPerToken !== "number" || inrPerToken <= 0
            ? `${spec.label}/INR rate unavailable; cannot size the swap.`
            : "That amount is too small to swap.",
      },
      { status: 502 }
    );
  }

  try {
    const quote = await getQuote(spec.mint, brand.mint, sized.baseUnits);
    const tx = await buildSwapTransaction(quote, userPublicKey);
    return Response.json({
      ok: true,
      swapTransaction: tx.swapTransaction,
      lastValidBlockHeight: tx.lastValidBlockHeight ?? null,
      outAmount: quote.outAmount,
      input,
      inputLabel: spec.label,
      inputAmount: sized.tokenAmount,
      amountBaseUnits: sized.baseUnits,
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

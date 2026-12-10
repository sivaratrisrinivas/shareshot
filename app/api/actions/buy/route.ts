/**
 * GET/POST /api/actions/buy — the Blink endpoint.
 *
 * GET  returns Action metadata (icon, title, description, label, parameters)
 *      so a Blink renders as a buy button on X.
 * POST takes the signer's account and returns a base64 transaction for that
 *      account to sign.
 *
 * The transaction is built by the same lib/jupiter.ts path the in-app buy uses,
 * so a friend buying from X gets the identical swap. Only curated brands are
 * served, keyed by ticker rather than mint, so this cannot become a generic
 * swap proxy.
 *
 * The amount is the brief's ~Rs 50, fixed here: an Action parameter would let a
 * crafted URL request any amount, and the demo has no need for it.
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
import { LISTED_BRANDS } from "@/lib/tickers";
import {
  actionError,
  actionResponseHeaders,
  appOrigin,
} from "@/lib/blink";

export const maxDuration = 45;

const AMOUNT_INR = 50;
/** Blink query params are strings; `amount` is what the share text uses. */
const DEFAULT_TICKER = "AAPL";

/**
 * Which token the Blink spends, from `?input=SOL|USDC`.
 *
 * A Blink is signed by whatever wallet opens it, and the common case is one
 * holding SOL. Callers may ask for USDC explicitly; anything unrecognised falls
 * back to the default rather than failing, because a Blink URL is pasted into
 * social posts by hand and a typo there should not kill the button.
 */
function inputFrom(url: URL): SwapInput {
  const raw = (url.searchParams.get("input") ?? "").trim().toUpperCase();
  return isSwapInput(raw) ? raw : DEFAULT_SWAP_INPUT;
}

/** Resolve the brand from the ticker in the URL. Returns null if not listed. */
function brandFor(ticker: string | null) {
  const t = (ticker ?? DEFAULT_TICKER).trim().toUpperCase();
  return LISTED_BRANDS.find((b) => b.usTicker === t) ?? null;
}

/* -------------------------------------------------------------------------- */
/* GET: metadata                                                              */
/* -------------------------------------------------------------------------- */

export async function GET(request: Request) {
  const origin = appOrigin(request);
  const url = new URL(request.url);
  const brand = brandFor(url.searchParams.get("ticker"));

  if (!brand) {
    return actionError(
      `No listed company for that ticker. Try one of: ${LISTED_BRANDS.map((b) => b.usTicker).join(", ")}.`,
      404
    );
  }

  const input = inputFrom(url);
  const spec = SWAP_INPUTS[input];

  // Live price so the unfurled card shows a real number, not a placeholder.
  const prices = await getPrices([spec.coingeckoId]).catch(() => null);
  const inrPerToken = prices?.[spec.coingeckoId]?.inr;
  const approx =
    typeof inrPerToken === "number" && inrPerToken > 0
      ? `About ${(AMOUNT_INR / inrPerToken).toFixed(input === "SOL" ? 4 : 2)} ${spec.label}, swapped on Solana.`
      : `Swapped from ${spec.label} on Solana.`;

  // The action href carries `input` so the POST builds the token the card
  // described. Without it the description and the transaction could disagree.
  const href = `/api/actions/buy?ticker=${brand.usTicker}&input=${input}`;

  return Response.json(
    {
      type: "action",
      icon: `${origin}/blink-icon.png`,
      title: `Own ₹${AMOUNT_INR} of ${brand.brand}`,
      description: [
        `${brand.brand} (${brand.parentCompany}, ${brand.usTicker}) as a tokenized stock on Solana.`,
        approx,
        "Works at any hour, even while Nasdaq is closed.",
      ].join(" "),
      label: `Own ₹${AMOUNT_INR} of ${brand.brand}`,
      links: {
        actions: [
          {
            type: "transaction",
            label: `Own ₹${AMOUNT_INR} of ${brand.brand}`,
            href,
          },
        ],
      },
    },
    { headers: actionResponseHeaders() }
  );
}

/* -------------------------------------------------------------------------- */
/* POST: build the transaction                                                */
/* -------------------------------------------------------------------------- */

export async function POST(request: Request) {
  const url = new URL(request.url);
  const brand = brandFor(url.searchParams.get("ticker"));
  if (!brand) {
    return actionError("That ticker is not in the listed-brands table.", 404);
  }

  let body: { account?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return actionError("Expected a JSON body with an 'account' field.");
  }

  const account = typeof body.account === "string" ? body.account.trim() : "";
  // A Solana pubkey is 32 bytes of base58.
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(account)) {
    return actionError("A valid base58 'account' is required to sign the swap.");
  }

  const input = inputFrom(url);
  const spec = SWAP_INPUTS[input];

  const prices = await getPrices([spec.coingeckoId]).catch(() => null);
  const inrPerToken = prices?.[spec.coingeckoId]?.inr;
  const sized = inrToBaseUnits(AMOUNT_INR, input, inrPerToken);
  if (!sized) {
    return actionError(
      typeof inrPerToken !== "number" || inrPerToken <= 0
        ? `${spec.label}/INR rate unavailable right now. Try again shortly.`
        : "That amount is too small to swap.",
      502
    );
  }

  try {
    const quote = await getQuote(spec.mint, brand.mint, sized.baseUnits);
    const tx = await buildSwapTransaction(quote, account);
    const tokensOut = Number(quote.outAmount) / 10 ** 8;

    // parentCompany already carries its own period ("Apple Inc."), so strip a
    // trailing one before adding sentence punctuation.
    const company = brand.parentCompany.replace(/\.$/, "");

    return Response.json(
      {
        type: "transaction",
        transaction: tx.swapTransaction,
        message: `You now own about ${tokensOut.toFixed(6)} ${brand.xStockSymbol}, a slice of ${company}. Data by Coingecko API.`,
      },
      { headers: actionResponseHeaders() }
    );
  } catch (e) {
    const status = e instanceof Error && "status" in e ? (e.status as number) : 502;
    return actionError(
      status === 422
        ? "No swap route for that amount right now. Try again shortly."
        : "Could not build the swap transaction.",
      status === 422 ? 422 : 502
    );
  }
}

/* -------------------------------------------------------------------------- */
/* OPTIONS: CORS preflight                                                    */
/* -------------------------------------------------------------------------- */

export function OPTIONS() {
  return new Response(null, { status: 204, headers: actionResponseHeaders() });
}

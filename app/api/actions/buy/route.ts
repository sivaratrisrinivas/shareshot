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
import { USDC_MINT, buildSwapTransaction, getQuote, usdcToBaseUnits } from "@/lib/jupiter";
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

  // Live price so the unfurled card shows a real number, not a placeholder.
  const prices = await getPrices(["usd-coin"]).catch(() => null);
  const usdcInr = prices?.["usd-coin"]?.inr;
  const approx = typeof usdcInr === "number" && usdcInr > 0
    ? `About ${(AMOUNT_INR / usdcInr).toFixed(2)} USDC, swapped on Solana.`
    : "Swapped from USDC on Solana.";

  return Response.json(
    {
      type: "action",
      icon: `${origin}/blink-icon.svg`,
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
            href: `/api/actions/buy?ticker=${brand.usTicker}`,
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

  const prices = await getPrices(["usd-coin"]).catch(() => null);
  const usdcInr = prices?.["usd-coin"]?.inr;
  if (typeof usdcInr !== "number" || usdcInr <= 0) {
    return actionError("USDC/INR rate unavailable right now. Try again shortly.", 502);
  }

  const amountBaseUnits = usdcToBaseUnits(AMOUNT_INR / usdcInr);
  if (amountBaseUnits <= 0) {
    return actionError("That amount is too small to swap.");
  }

  try {
    const quote = await getQuote(USDC_MINT, brand.mint, amountBaseUnits);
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

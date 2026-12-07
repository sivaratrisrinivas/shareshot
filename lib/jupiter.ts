/**
 * Jupiter Swap API client — SERVER ONLY.
 *
 * Flow (per the brief's architecture): the server gets a quote and builds an
 * UNSIGNED swap transaction, the user's wallet signs it on their device, and the
 * signed transaction is broadcast. The server never sees a private key and never
 * holds funds.
 *
 * Only the amounts and mints the app itself chooses are accepted; the mint must
 * be one from the curated table.
 */

const JUPITER = process.env.JUPITER_BASE_URL ?? "https://lite-api.jup.ag";

/** Mainnet USDC — the token the demo wallet holds. */
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

/** USDC has 6 decimals; amounts are always integers in base units. */
export const USDC_DECIMALS = 6;

export class JupiterError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "JupiterError";
  }
}

export type Quote = {
  inputMint: string;
  outputMint: string;
  /** Base units in, as a string (Jupiter returns strings for big numbers). */
  inAmount: string;
  outAmount: string;
  otherAmountThreshold: string;
  priceImpactPct: string;
  slippageBps: number;
  routePlan: Array<{ swapInfo?: { label?: string } }>;
};

/** INR per USDC is not assumed; the caller passes the amount already in USDC. */
export function usdcToBaseUnits(usdc: number): number {
  return Math.round(usdc * 10 ** USDC_DECIMALS);
}

async function jup<T>(path: string, init?: RequestInit, attempt = 0): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${JUPITER}${path}`, {
      ...init,
      headers: { accept: "application/json", ...(init?.headers ?? {}) },
      cache: "no-store",
    });
  } catch (e) {
    throw new JupiterError(`Jupiter unreachable: ${String(e)}`, 502);
  }

  // Jupiter's public endpoint is rate-limited per IP. Several swaps in a
  // burst (a demo take, or a repeated tap) can 429 even when the code is
  // fine, so back off before giving up. Two retries with growing delays
  // ride out a short burst.
  if (res.status === 429 && attempt < 3) {
    await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    return jup<T>(path, init, attempt + 1);
  }

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    // 400 from Jupiter usually means "no route" for this pair/amount.
    throw new JupiterError(
      `Jupiter ${res.status}: ${body.slice(0, 200)}`,
      res.status === 400 ? 422 : 502
    );
  }
  return (await res.json()) as T;
}

/** Get a quote for an exact-in swap. */
export async function getQuote(
  inputMint: string,
  outputMint: string,
  amountBaseUnits: number,
  slippageBps = 100
): Promise<Quote> {
  const q = new URLSearchParams({
    inputMint,
    outputMint,
    amount: String(amountBaseUnits),
    slippageBps: String(slippageBps),
    swapMode: "ExactIn",
  });
  return jup<Quote>(`/swap/v1/quote?${q.toString()}`);
}

export type SwapTransaction = {
  /** base64, unsigned — the wallet signs this on the device. */
  swapTransaction: string;
  /** Set by Jupiter when the route needs a fresh blockhash. */
  lastValidBlockHeight?: number;
};

/**
 * Build the unsigned swap transaction for `userPublicKey`.
 *
 * The quote is passed back verbatim as Jupiter issued it: re-deriving it here
 * would risk the transaction not matching the quoted amount.
 */
export async function buildSwapTransaction(
  quote: Quote,
  userPublicKey: string
): Promise<SwapTransaction> {
  return jup<SwapTransaction>("/swap/v1/swap", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      quoteResponse: quote,
      userPublicKey,
      // Let the wallet handle wrapping/unwrapping SOL; the demo trades USDC.
      wrapAndUnwrapSol: true,
      // Keep shared accounts OFF. Turning them on makes Jupiter reject
      // "Simple AMMs" with 400 "not supported with shared accounts", which
      // silently kills the swap for whichever brands route through them
      // (verified: CRM, V, HD and PFE all failed until this was false).
      useSharedAccounts: false,
      dynamicComputeUnitLimit: true,
      prioritizationFeeLamports: "auto",
    }),
  });
}

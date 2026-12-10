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

/** Mainnet USDC. */
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

/** USDC has 6 decimals; amounts are always integers in base units. */
export const USDC_DECIMALS = 6;

/**
 * Wrapped SOL. Jupiter wants the wrapped mint as the input for a SOL swap and
 * the wallet wraps/unwraps around it, which `wrapAndUnwrapSol` below handles.
 */
export const SOL_MINT = "So11111111111111111111111111111111111111112";

/** SOL has 9 decimals (lamports). */
export const SOL_DECIMALS = 9;

/**
 * Which token the buyer pays with.
 *
 * SOL is the default because a wallet that has just been funded holds SOL and
 * nothing else: asking for USDC first means two funding steps before the
 * product works at all.
 */
export type SwapInput = "SOL" | "USDC";
export const DEFAULT_SWAP_INPUT: SwapInput = "SOL";

/**
 * Mint, decimals and CoinGecko id for each input token, kept in one record.
 *
 * They have to agree. Sizing an amount with one token's decimals and quoting
 * with another's mint yields a transaction for the wrong quantity, and nothing
 * complains until a wallet refuses to sign it or the user pays the wrong sum.
 */
export const SWAP_INPUTS: Record<
  SwapInput,
  { mint: string; decimals: number; coingeckoId: string; label: string }
> = {
  SOL: {
    mint: SOL_MINT,
    decimals: SOL_DECIMALS,
    coingeckoId: "solana",
    label: "SOL",
  },
  USDC: {
    mint: USDC_MINT,
    decimals: USDC_DECIMALS,
    coingeckoId: "usd-coin",
    label: "USDC",
  },
};

/** Narrow an untrusted request field to a known input token. */
export function isSwapInput(v: unknown): v is SwapInput {
  return v === "SOL" || v === "USDC";
}

/** Amounts go to Jupiter as integers in base units, never as floats. */
export function toBaseUnits(amount: number, decimals: number): number {
  return Math.round(amount * 10 ** decimals);
}

/**
 * Size an INR amount in the input token.
 *
 * Every route needs the same three steps — pick the token, read its INR price,
 * convert — and they must agree, so the calculation lives in one place. The
 * caller supplies the price rather than this function fetching it, which keeps
 * the conversion testable and lets a route reuse a price it already has.
 *
 * Returns null when the price is missing or nonsense, so callers can answer
 * with a 502 rather than quoting a swap for zero tokens.
 */
export function inrToBaseUnits(
  amountInr: number,
  input: SwapInput,
  inrPerToken: number | null | undefined
): { baseUnits: number; tokenAmount: number } | null {
  if (typeof inrPerToken !== "number" || !Number.isFinite(inrPerToken) || inrPerToken <= 0) {
    return null;
  }
  const tokenAmount = amountInr / inrPerToken;
  const baseUnits = toBaseUnits(tokenAmount, SWAP_INPUTS[input].decimals);
  if (baseUnits <= 0) return null;
  return { baseUnits, tokenAmount };
}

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
      // Let the wallet handle wrapping/unwrapping SOL. Required whenever the
      // input is the wrapped SOL mint, and harmless otherwise.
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

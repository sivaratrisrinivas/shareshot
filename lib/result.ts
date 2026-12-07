/**
 * Shapes shared by the API routes and the client components.
 *
 * Deliberately free of server-only imports (no sharp, no env reads) so a Client
 * Component can import these types without pulling server code into the bundle.
 * Values here always come from a real API response — never a placeholder.
 */

/** Live price from CoinGecko, in the two currencies the UI shows. */
export type PriceBlock = {
  inr: number | null;
  usd: number | null;
  /** CoinGecko's own last_updated_at, unix seconds. Null when unavailable. */
  asOf: number | null;
};

/**
 * The "what if" maths. Every field is nullable on purpose: a missing or too
 * short series must render as "unavailable", never as a zero or a guess.
 */
export type WhatIfBlock = {
  /** The amount compared, in INR. */
  amountInr: number;
  /** Value today of that amount invested a year ago in the stock. */
  now: number | null;
  changePct: number | null;
  /** Same amount, same period, in Bitcoin. */
  btcNow: number | null;
  btcChangePct: number | null;
  /** Data points backing the series (0 = CoinGecko had no series). */
  points: number;
};

/** Everything the result card renders for one listed brand. */
export type Card = {
  coingeckoId: string;
  brand: string;
  company: string;
  usTicker: string;
  xStockSymbol: string;
  mint: string;
  price: PriceBlock;
  whatIf: WhatIfBlock;
};

/** A same-category peer offered by the not-tokenized fallback. */
export type Closest = {
  brand: string;
  company: string;
  usTicker: string;
  xStockSymbol: string;
  card: Card | null;
};

/** Response body of POST /api/identify. */
export type IdentifyResponse = {
  ok: true;
  /** Brand visible in the photo, e.g. "Amul". */
  brand: string;
  /** Product guess, e.g. "running shoes". */
  product: string;
  confidence: number;
  /** One short line from the vision model. */
  reason: string;
  /** The listed brand this mapped to, with live data. Null when not listed. */
  card: Card | null;
  /** Same-category listed peer, for the honest fallback. */
  closest: Closest | null;
};

/** Error body shared by both routes. */
export type ApiError = { ok: false; error: string };

/**
 * CoinGecko client — SERVER ONLY.
 *
 * The key is read from process.env inside a module that is only ever imported
 * from route handlers (server), never from a Client Component. There is no
 * NEXT_PUBLIC_ prefix anywhere, so the value cannot be inlined into the bundle.
 *
 * The coin ids in LISTED_BRANDS are all distinct ids, so we always use the
 * /simple/price bulk endpoint rather than /simple/token_price/solana (which
 * keys by mint and could silently cross two issuers of the same stock).
 */

const INR = "inr";

/** Error class with an HTTP status so callers can pick a fallback. */
export class CoinGeckoError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "CoinGeckoError";
  }
}

type KeyMode = "header" | "pro-header" | "none";

/**
 * Host and header are a COUPLED pair. A Pro key sent to api.coingecko.com
 * returns 400 error 10010 telling you to move to pro-api.coingecko.com; a demo
 * key sent to the Pro host returns 401. So we always try them together.
 *
 *   demo key  -> https://api.coingecko.com     + x-cg-demo-api-key
 *   pro key   -> https://pro-api.coingecko.com + x-cg-pro-api-key
 *
 * COINGECKO_BASE_URL still wins if set explicitly (use it to pin a host).
 */
type Endpoint = { mode: KeyMode; host: string; header: string };

const DEMO: Endpoint = {
  mode: "header",
  host: "https://api.coingecko.com/api/v3",
  header: "x-cg-demo-api-key",
};
const PRO: Endpoint = {
  mode: "pro-header",
  host: "https://pro-api.coingecko.com/api/v3",
  header: "x-cg-pro-api-key",
};

function pinnedBase(): string | undefined {
  const raw = process.env.COINGECKO_BASE_URL?.trim();
  if (!raw || raw === "https://api.coingecko.com/api/v3") return undefined;
  return raw.replace(/\/$/, "");
}

/** Declared key type, so an explicit setting narrows the order. */
function declared(): KeyMode | undefined {
  const raw = process.env.COINGECKO_KEY_MODE?.toLowerCase();
  if (raw === "pro-header" || raw === "pro_header" || raw === "x-cg-pro-api-key")
    return "pro-header";
  if (raw === "header" || raw === "x-cg-demo-api-key") return "header";
  if (raw === "none") return "none";
  return undefined;
}

/**
 * Endpoint order to try. An explicit mode pins one host+header; otherwise both
 * pairs are attempted so the app works whether the hackathon issued a Demo or
 * an Analyst/Pro key — without anyone reading or pasting the key into chat.
 */
function endpointOrder(): Endpoint[] {
  const pinned = pinnedBase();
  const decl = declared();

  if (decl === "none") return [];
  if (decl === "header" && pinned)
    return [{ ...DEMO, host: pinned }, { ...PRO, host: pinned }];
  if (decl === "pro-header" && pinned)
    return [{ ...PRO, host: pinned }, { ...PRO, host: "https://api.coingecko.com/api/v3" }];
  if (decl === "header") return [DEMO, PRO];
  if (decl === "pro-header") return [PRO, DEMO];
  if (pinned) return [{ ...PRO, host: pinned }, { ...PRO, host: DEMO.host }];
  return [PRO, DEMO]; // the hackathon issues Analyst/Pro keys, so probe it first
}

function headers(endpoint: Endpoint): Record<string, string> {
  const h: Record<string, string> = { accept: "application/json" };
  const key = process.env.COINGECKO_API_KEY;
  if (key && endpoint.mode !== "none") h[endpoint.header] = key;
  return h;
}

/**
 * Minimal in-memory TTL cache. CoinGecko's free tier is rate-limited hard, and
 * several callers hit it in parallel while rendering one page. One shared entry
 * per key collapses that to a single upstream call.
 *
 * Map-level: a single Vercel instance, which is all this demo needs.
 */
const store = new Map<string, { value: unknown; expires: number }>();

/** Which host+header pair succeeded last, so later calls go straight to it. */
let goodKey: string | undefined;

async function cg<T>(path: string, ttlMs: number): Promise<T> {
  const order = endpointOrder();
  const pinned = pinnedBase();

  // Probe the endpoint known to work before the others.
  order.sort((a, b) =>
    (goodKey && a.mode === goodKey ? -1 : 0) -
    (goodKey && b.mode === goodKey ? -1 : 0)
  );

  let lastErr: unknown = null;
  let stale: { value: T; expires: number } | undefined;

  for (const endpoint of order) {
    const url = `${pinned ?? endpoint.host}${path}`;
    const cacheKey = `${url}`;
    const hit = store.get(cacheKey);
    if (hit && hit.expires > Date.now()) return hit.value as T;
    if (hit) stale = hit as { value: T; expires: number };

    let res: Response;
    try {
      res = await fetch(url, {
        headers: headers(endpoint),
        cache: "no-store",
      });
    } catch (e) {
      lastErr = e;
      continue;
    }

    if (res.status === 401 || res.status === 403) {
      // Wrong header for this key: try the next pair.
      lastErr = new CoinGeckoError(
        `CoinGecko rejected ${endpoint.header}`,
        res.status
      );
      continue;
    }

    if (res.status === 400) {
      // CoinGecko 10010 = "Pro key must use pro-api host": pair is mismatched.
      const body = await res.text().catch(() => "");
      lastErr = new CoinGeckoError(
        `CoinGecko 400: ${body.slice(0, 160)}`,
        400
      );
      if (body.includes("10010")) continue;
      break;
    }

    if (res.status === 429) {
      lastErr = new CoinGeckoError("CoinGecko rate limit exceeded", 429);
      break; // both hosts share one quota, so the second will 429 too
    }

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      lastErr = new CoinGeckoError(
        `CoinGecko ${res.status}: ${body.slice(0, 160)}`,
        res.status
      );
      break;
    }

    goodKey = endpoint.mode;
    const value = (await res.json()) as T;
    store.set(cacheKey, { value, expires: Date.now() + ttlMs });
    return value;
  }

  // A stale entry beats a failed render while the limit or key recovers.
  if (stale) return stale.value;
  if (lastErr instanceof CoinGeckoError) throw lastErr;
  throw new CoinGeckoError(
    `CoinGecko request failed: ${String(lastErr)}`,
    502
  );
}

/** 60s for live prices — long enough to ride out the rate limit, short enough to look live. */
const PRICE_TTL = 60_000;
/** 6 hours for history: a daily series does not move within the demo. */
const HISTORY_TTL = 6 * 60 * 60_000;

export type PriceMap = Record<
  string,
  { usd?: number; inr?: number; last_updated_at?: number }
>;

/**
 * Live price for a set of CoinGecko ids, in both USD and INR.
 * Every entry on a data screen is rendered from this response.
 */
export async function getPrices(ids: string[]): Promise<PriceMap> {
  if (ids.length === 0) return {};
  const unique = [...new Set(ids)];
  const q = encodeURIComponent(unique.join(","));
  return cg<PriceMap>(
    `/simple/price?ids=${q}&vs_currencies=usd,inr&include_last_updated_at=true`,
    PRICE_TTL
  );
}

export type MarketChart = { prices: [number, number][] };

/**
 * 365-day price history for one coin, in INR. Used by the "what if" line.
 * Returns an empty prices array when CoinGecko has no series for that coin —
 * callers must treat that as "unavailable", never as zero.
 */
export async function getHistory(id: string): Promise<MarketChart> {
  const q = encodeURIComponent(id);
  return cg<MarketChart>(
    `/coins/${q}/market_chart?vs_currency=${INR}&days=365&interval=daily`,
    HISTORY_TTL
  );
}

/**
 * Coind id used for the Bitcoin comparison in the "what if" line.
 * Shared so the BTC series is fetched once per render.
 */
export const BITCOIN_ID = "bitcoin";

/**
 * The "what if" calculation, kept pure so it can be tested against a hand
 * calculation. Returns nulls rather than guessing when the series is missing
 * or too short to mean "a year ago".
 */
export type WhatIf = {
  /** Value today of `amount` invested one year ago. */
  now: number | null;
  /** Percent change over the period. */
  changePct: number | null;
  /** Value of the same amount in Bitcoin over the same period. */
  btcNow: number | null;
  btcChangePct: number | null;
  /** How many data points backed this (0 = no series). */
  points: number;
};

export function computeWhatIf(
  chart: MarketChart | null,
  btcChart: MarketChart | null,
  amountInr: number
): WhatIf {
  const out: WhatIf = {
    now: null,
    changePct: null,
    btcNow: null,
    btcChangePct: null,
    points: chart?.prices?.length ?? 0,
  };
  const first = chart?.prices?.[0]?.[1];
  const last = chart?.prices?.[chart.prices.length - 1]?.[1];
  if (first && last && first > 0) {
    out.now = (amountInr * last) / first;
    out.changePct = ((last - first) / first) * 100;
  }
  const bFirst = btcChart?.prices?.[0]?.[1];
  const bLast = btcChart?.prices?.[btcChart.prices.length - 1]?.[1];
  if (bFirst && bLast && bFirst > 0) {
    out.btcNow = (amountInr * bLast) / bFirst;
    out.btcChangePct = ((bLast - bFirst) / bFirst) * 100;
  }
  return out;
}
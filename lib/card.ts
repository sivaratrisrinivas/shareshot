/**
 * Build a result Card for a listed brand from live CoinGecko data.
 *
 * SERVER ONLY. Kept out of the route handler so the identify route, the price
 * route, and scripts/verify-data all build the card the same way.
 *
 * Failure policy: a price or history that CoinGecko cannot supply becomes null,
 * which the UI renders as "unavailable". Nothing here ever substitutes a made-up
 * number, and the card is only returned when the brand is in the curated table.
 */

import {
  BITCOIN_ID,
  CoinGeckoError,
  computeWhatIf,
  getHistory,
  getPrices,
} from "./coingecko";
import type { ListedBrand } from "./tickers";
import type { Card } from "./result";

/** The brief's demo amount: "your Rs 5,000 shoe". */
export const WHAT_IF_AMOUNT_INR = 5000;

/**
 * Fetch live data for one brand and assemble its card.
 *
 * The Bitcoin series is fetched alongside the stock's, because the brief's
 * "what if" line compares the two over the same period.
 */
export async function buildCard(brand: ListedBrand): Promise<Card> {
  const [prices, chart, btcChart] = await Promise.all([
    getPrices([brand.coingeckoId, BITCOIN_ID]).catch((e) => {
      if (e instanceof CoinGeckoError) return null;
      throw e;
    }),
    getHistory(brand.coingeckoId).catch(() => null),
    getHistory(BITCOIN_ID).catch(() => null),
  ]);

  const p = prices?.[brand.coingeckoId];
  const whatIf = computeWhatIf(chart, btcChart, WHAT_IF_AMOUNT_INR);

  return {
    coingeckoId: brand.coingeckoId,
    brand: brand.brand,
    company: brand.parentCompany,
    usTicker: brand.usTicker,
    xStockSymbol: brand.xStockSymbol,
    mint: brand.mint,
    price: {
      inr: typeof p?.inr === "number" ? p.inr : null,
      usd: typeof p?.usd === "number" ? p.usd : null,
      asOf: typeof p?.last_updated_at === "number" ? p.last_updated_at : null,
    },
    whatIf: {
      amountInr: WHAT_IF_AMOUNT_INR,
      now: whatIf.now,
      changePct: whatIf.changePct,
      btcNow: whatIf.btcNow,
      btcChangePct: whatIf.btcChangePct,
      points: whatIf.points,
    },
  };
}

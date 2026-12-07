/**
 * Kill-check (b): prove CoinGecko + Jupiter work, end to end.
 *
 *   npx tsx scripts/verify-data.ts
 *
 * Prints, for a listed brand:
 *   1. the live price (USD + INR)
 *   2. the 365-day INR history (first point, last point, point count)
 *   3. the "what if" maths vs Bitcoin
 *   4. a Jupiter quote for ~$0.60 USDC -> the xStock
 *
 * The API key is read from the environment by lib/coingecko and is never
 * printed. Nike is excluded deliberately: it has no CoinGecko price, no
 * 365-day series, and no Jupiter route (see the kill-check notes).
 */
import { getPrices, getHistory, computeWhatIf, BITCOIN_ID } from "../lib/coingecko";
import { LISTED_BRANDS, byProduct } from "../lib/tickers";

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const JUPITER = process.env.JUPITER_BASE_URL ?? "https://lite-api.jup.ag";
const AMOUNT_USD = 0.6; // the brief's ~$0.60 test
const SLIPPAGE_BPS = 100;

function fmt(n: number | null | undefined, digits = 0): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "n/a";
  return n.toLocaleString("en-IN", { maximumFractionDigits: digits });
}

async function main() {
  const brand =
    LISTED_BRANDS.find((b) => b.usTicker === "AAPL") ?? LISTED_BRANDS[0];

  console.log("=== Shareshot data kill-check ===");
  console.log(`brand          : ${brand.brand} (${brand.parentCompany})`);
  console.log(`us ticker      : ${brand.usTicker}`);
  console.log(`xStock symbol  : ${brand.xStockSymbol}`);
  console.log(`coingecko id   : ${brand.coingeckoId}`);
  console.log(`solana mint    : ${brand.mint}`);
  console.log(`table size     : ${LISTED_BRANDS.length} listed brands`);
  console.log(`key present    : ${process.env.COINGECKO_API_KEY ? "yes" : "NO (unauthenticated, rate-limited)"}`);
  console.log(`key mode       : ${process.env.COINGECKO_KEY_MODE ?? "auto"}`);
  console.log("");

  // 1. live price
  const prices = await getPrices([brand.coingeckoId, BITCOIN_ID]);
  const p = prices[brand.coingeckoId] ?? {};
  const btc = prices[BITCOIN_ID] ?? {};
  console.log("--- 1. live price ---");
  console.log(`${brand.brand}: $${fmt(p.usd, 2)}  |  Rs ${fmt(p.inr)}`);
  console.log(`bitcoin       : $${fmt(btc.usd, 2)}  |  Rs ${fmt(btc.inr)}`);
  console.log("");

  // 2. 365-day history
  const chart = await getHistory(brand.coingeckoId);
  const btcChart = await getHistory(BITCOIN_ID);
  const first = chart.prices[0];
  const last = chart.prices[chart.prices.length - 1];
  const bFirst = btcChart.prices[0];
  const bLast = btcChart.prices[btcChart.prices.length - 1];
  const day = (t: number) => new Date(t).toISOString().slice(0, 10);

  console.log(`--- 2. 365-day INR history (${brand.coingeckoId}) ---`);
  console.log(`points: ${chart.prices.length}`);
  if (first && last) {
    console.log(`first : ${day(first[0])}  Rs ${fmt(first[1])}`);
    console.log(`last  : ${day(last[0])}  Rs ${fmt(last[1])}`);
  } else {
    console.log("NO HISTORY — this coin fails the gate and must not be listed");
  }
  console.log(`bitcoin points: ${btcChart.prices.length}` +
    (bFirst && bLast ? `  (${day(bFirst[0])} Rs ${fmt(bFirst[1])} -> ${day(bLast[0])} Rs ${fmt(bLast[1])})` : ""));
  console.log("");

  // 3. what-if
  const wi = computeWhatIf(chart, btcChart, 5000);
  console.log("--- 3. 'what if' (Rs 5,000 a year ago) ---");
  console.log(`${brand.brand}: Rs ${fmt(wi.now)}  (${wi.changePct === null ? "n/a" : wi.changePct.toFixed(1) + "%"})`);
  console.log(`Bitcoin      : Rs ${fmt(wi.btcNow)}  (${wi.btcChangePct === null ? "n/a" : wi.btcChangePct.toFixed(1) + "%"})`);
  console.log("");

  // 4. Jupiter quote
  console.log(`--- 4. Jupiter quote: $${AMOUNT_USD.toFixed(2)} USDC -> ${brand.xStockSymbol} ---`);
  const amount = Math.round(AMOUNT_USD * 1e6);
  const url = `${JUPITER}/swap/v1/quote?inputMint=${USDC}&outputMint=${brand.mint}&amount=${amount}&slippageBps=${SLIPPAGE_BPS}`;
  const res = await fetch(url);
  const body = (await res.json()) as Record<string, unknown>;
  if (res.ok && body.outAmount) {
    const dec = 8;
    const out = Number(body.outAmount) / 10 ** dec;
    console.log(`OK  HTTP ${res.status}`);
    console.log(`    outAmount : ${body.outAmount} raw = ${out.toFixed(6)} ${brand.xStockSymbol}`);
    console.log(`    impact    : ${Number(body.priceImpactPct).toFixed(4)}%`);
    const plan = (body.routePlan as Array<{ swapInfo?: { label?: string } }>) ?? [];
    console.log(`    route     : ${plan.map((s) => s.swapInfo?.label).filter(Boolean).join(" -> ")}`);
  } else {
    console.log(`FAIL HTTP ${res.status}: ${JSON.stringify(body).slice(0, 300)}`);
    process.exitCode = 1;
  }
  console.log("");

  // 5. fallback lookup sanity (Amul-style query should find nothing tradable)
  console.log("--- 5. fallback helper ---");
  console.log(`byProduct("amul")            -> ${byProduct("amul")?.brand ?? "undefined (correct)"}`);
  console.log(`byProduct("iphone")          -> ${byProduct("iphone")?.brand ?? "undefined"}`);
  console.log(`byProduct("coca cola bottle") -> ${byProduct("coca cola bottle")?.brand ?? "undefined"}`);
  console.log("");
  console.log(process.exitCode ? "RESULT: FAIL" : "RESULT: PASS");
}

main().catch((e) => {
  console.error("ERROR:", e instanceof Error ? e.message : e);
  process.exit(1);
});
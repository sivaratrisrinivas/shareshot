/**
 * Kill-check: prove the Jupiter swap path, end to end, without spending money.
 *
 *   npx tsx scripts/verify-swap.ts                    # all 23 brands, SOL input
 *   npx tsx scripts/verify-swap.ts --input USDC       # pay with USDC instead
 *   npx tsx scripts/verify-swap.ts AAPL TSLA          # just a few tickers
 *
 * For each listed brand it builds a real unsigned mainnet transaction through
 * the same lib/jupiter.ts path the API route uses, then dry-runs it against
 * mainnet with `simulateTransaction`. The dry-run executes the whole
 * instruction sequence — Jupiter route, Whirlpool, token account creation —
 * against live chain state, so a pass here means the transaction a wallet would
 * sign is actually valid.
 *
 * The input token defaults to SOL because that is what the app defaults to, and
 * a brand can route fine from USDC while having no SOL route at all. The quote
 * size is derived from the live CoinGecko rate for the chosen token, not a
 * hard-coded lamport count, so it stays Rs 50 as the price moves.
 *
 * WHAT THIS DOES NOT PROVE: it is not a real swap. Nothing is signed, nothing is
 * broadcast, no signature exists, no Solscan link and no ownership. It cannot
 * stand in for the demo's real mainnet swap (brief section 14). It exists to
 * catch "the buy button never worked" weeks before anyone finds out on camera.
 *
 * Fee payer: the simulation needs an account that can pay fees, so the first
 * funded mainnet account from a short candidate list is borrowed as the fee
 * payer. That account is never signed with and nothing is sent. Signatures are
 * all zero, so the RPC will not broadcast it even by mistake.
 *
 * No server needed — it calls the libraries directly.
 */
import { Connection, PublicKey, VersionedTransaction } from "@solana/web3.js";
import { getPrices } from "../lib/coingecko";
import {
  DEFAULT_SWAP_INPUT,
  SWAP_INPUTS,
  buildSwapTransaction,
  getQuote,
  inrToBaseUnits,
  isSwapInput,
  type SwapInput,
} from "../lib/jupiter";
import { LISTED_BRANDS } from "../lib/tickers";

/**
 * Read-only RPC for the dry-run. This runs in Node, not a browser, so the
 * Origin-blocking that breaks api.mainnet-beta.solana.com in the app does not
 * apply here. SOLANA_RPC_URL is read deliberately: this script only makes
 * read/simulate calls, so it needs no NEXT_PUBLIC_ inlining.
 */
const RPC = process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com";

/** Mirrors the route's sizing so the dry-run tests the real amount. */
const AMOUNT_INR = 50;

/**
 * Funded mainnet accounts, used ONLY as a borrowed fee payer so the dry-run can
 * get past the fee check. Our own wallet is deliberately not first: a fresh
 * wallet has no SOL and the simulation dies with InvalidAccountForFee before it
 * reaches any of the interesting code.
 */
const FEE_PAYER_CANDIDATES = [
  // Token program authority and known system accounts, always funded.
  "5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1",
  "CrR7W3nhUoJDdVQLAkhWm83YPC9XPXEHoL6fjuPAHiL2",
  "BSenddLfyuBRzyPLK5tVD9nBSWaZGsHTGS5esF1XGjaZ",
];

type Row = {
  ticker: string;
  brand: string;
  quoteOk: boolean;
  txBuilt: boolean;
  simulated: boolean;
  err: string | null;
  units: number | undefined;
  logs: number;
};

async function runOne(
  conn: Connection,
  feePayer: string,
  ticker: string,
  input: SwapInput,
  baseUnits: number
): Promise<Row> {
  const brand = LISTED_BRANDS.find((b) => b.usTicker === ticker);
  const row: Row = {
    ticker,
    brand: brand?.brand ?? "(not in table)",
    quoteOk: false,
    txBuilt: false,
    simulated: false,
    err: "not in table",
    units: undefined,
    logs: 0,
  };
  if (!brand) return row;

  try {
    const quote = await getQuote(SWAP_INPUTS[input].mint, brand.mint, baseUnits);
    row.quoteOk = true;
    const { swapTransaction } = await buildSwapTransaction(quote, feePayer);
    row.txBuilt = true;

    const tx = VersionedTransaction.deserialize(
      new Uint8Array(Buffer.from(swapTransaction, "base64"))
    );

    const sim = await conn.simulateTransaction(tx, {
      sigVerify: false,
      replaceRecentBlockhash: true,
    });
    row.simulated = true;
    row.err = sim.value.err ? JSON.stringify(sim.value.err) : null;
    row.units = sim.value.unitsConsumed;
    row.logs = sim.value.logs?.length ?? 0;
    row.ticker = brand.usTicker;
    row.brand = brand.brand;
  } catch (e) {
    row.err = String(e).slice(0, 90);
  }
  return row;
}

async function main() {
  const argv = process.argv.slice(2);

  // --input TOKEN, or --input=TOKEN
  let input: SwapInput = DEFAULT_SWAP_INPUT;
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--input") {
      const v = (argv[++i] ?? "").toUpperCase();
      if (!isSwapInput(v)) {
        console.error(`--input must be SOL or USDC, got "${v || "(nothing)"}"`);
        process.exit(2);
      }
      input = v;
      continue;
    }
    if (a.startsWith("--input=")) {
      const v = a.slice("--input=".length).toUpperCase();
      if (!isSwapInput(v)) {
        console.error(`--input must be SOL or USDC, got "${v}"`);
        process.exit(2);
      }
      input = v;
      continue;
    }
    if (a.startsWith("--")) {
      console.error(`Unknown flag: ${a}`);
      process.exit(2);
    }
    rest.push(a);
  }

  const spec = SWAP_INPUTS[input];
  const targets = rest.length
    ? rest.map((t) => t.toUpperCase())
    : LISTED_BRANDS.map((b) => b.usTicker);

  const conn = new Connection(RPC, "confirmed");

  // Size Rs 50 from the live rate, exactly as the route does. A hard-coded
  // amount would silently stop testing what the app actually sends.
  const prices = await getPrices([spec.coingeckoId]);
  const inrPerToken = prices[spec.coingeckoId]?.inr;
  const sized = inrToBaseUnits(AMOUNT_INR, input, inrPerToken);
  if (!sized) {
    console.error(
      `Cannot size Rs ${AMOUNT_INR} of ${spec.label}: ${spec.coingeckoId}/INR came back as ${inrPerToken}`
    );
    process.exit(2);
  }

  // Find one funded account to borrow as fee payer. A SOL-input swap also needs
  // the payer to hold the spent SOL itself, so borrow an account with a balance.
  let feePayer = FEE_PAYER_CANDIDATES[0];
  for (const cand of FEE_PAYER_CANDIDATES) {
    try {
      const bal = await conn.getBalance(new PublicKey(cand));
      if (bal > 0) {
        feePayer = cand;
        break;
      }
    } catch {
      /* try the next one */
    }
  }

  console.log("=== Shareshot swap dry-run (no signing, no sending) ===");
  console.log(`rpc        : ${RPC}`);
  console.log(`input      : ${spec.label} (${spec.mint})`);
  console.log(
    `amount     : Rs ${AMOUNT_INR} = ${sized.tokenAmount.toFixed(input === "SOL" ? 6 : 4)} ${spec.label} = ${sized.baseUnits} base units`
  );
  console.log(`rate       : Rs ${inrPerToken} / ${spec.label}`);
  console.log(`fee payer  : ${feePayer} (borrowed for simulation only)`);
  console.log(`brands     : ${targets.length}`);
  console.log("");
  console.log("ticker   brand                 quote  build  simulate  err / CU");
  console.log("─".repeat(78));

  const rows: Row[] = [];
  for (let i = 0; i < targets.length; i++) {
    rows.push(await runOne(conn, feePayer, targets[i], input, sized.baseUnits));
    // Jupiter rate-limits hard on its public endpoint: without a gap between
    // brands, requests 6+ return 429 even though the code is correct.
    if (i < targets.length - 1) await new Promise((r) => setTimeout(r, 800));
  }

  for (const r of rows) {
    const ok = (b: boolean) => (b ? "  ok  " : " FAIL ");
    const err = r.simulated
      ? r.err
        ? `err=${r.err}`
        : `success · ${r.units} CU · ${r.logs} logs`
      : r.err ?? "no sim";
    console.log(
      `${r.ticker.padEnd(8)} ${r.brand.slice(0, 19).padEnd(20)}${ok(r.quoteOk)}${ok(r.txBuilt)}  ${ok(r.simulated)}   ${err}`
    );
  }

  const passed = rows.filter((r) => r.simulated && !r.err).length;
  console.log("─".repeat(78));
  console.log(`RESULT: ${passed}/${rows.length} dry-ran clean with ${spec.label} input.`);
  const failures = rows.filter((r) => !(r.simulated && !r.err));
  if (failures.length) {
    console.log("");
    console.log("Failures:");
    for (const f of failures) {
      console.log(`  ${f.ticker.padEnd(8)} ${f.err ?? "no error text"}`);
    }
  }
  console.log("");
  console.log("Reminder: this proves the transaction is valid.");
  console.log("It is NOT a swap. Section 14 still needs a real signed mainnet swap.");
}

main().catch((e) => {
  console.error("Fatal:", e);
  process.exit(1);
});
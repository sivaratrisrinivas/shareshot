/**
 * Kill-check (c): vision accuracy on 30 product photos.
 *
 *   npx tsx scripts/vision-killcheck.ts [--json out.json]
 *
 * Ground truth comes from the filename: `<anything>__<expected>.<ext>`, where
 * `<expected>` is either a CoinGecko id from the curated table (e.g.
 * "apple-xstock") or "NONE" when the brand is deliberately NOT tokenized
 * (e.g. Amul). Photos are fetched by scripts/fetch-test-photos.ts.
 *
 * Reports two numbers, per the brief:
 *   - parent company correct
 *   - ticker correct
 * plus the binary "was the right company found" rate that the 70% gate uses,
 * and the false-positive rate on unlisted brands (a wrong buy is worse than
 * an honest "not listed").
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { identifyProduct, visionModel } from "../lib/vision";
import { normaliseImage, sniffMediaType } from "../lib/image";
import { LISTED_BRANDS } from "../lib/tickers";

const DIR = process.argv.includes("--dir")
  ? process.argv[process.argv.indexOf("--dir") + 1]
  : "test-photos";
const jsonIdx = process.argv.indexOf("--json");
const JSON_OUT = jsonIdx !== -1 ? process.argv[jsonIdx + 1] : null;

const MEDIA: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

type Row = {
  file: string;
  expected: string;
  gotBrand: string;
  gotProduct: string;
  matchId: string | null;
  closestId: string | null;
  confidence: number;
  reason: string;
  /** The listed company the app would have shown, or null. */
  shown: string | null;
  companyOk: boolean;
  tickerOk: boolean;
  error?: string;
};

function expectedFromName(file: string): string {
  const stem = file.replace(/\.[^.]+$/, "");
  const parts = stem.split("__");
  return (parts[1] ?? parts[0]).trim();
}

async function main() {
  let files: string[];
  try {
    files = readdirSync(DIR).filter((f) =>
      Object.keys(MEDIA).includes(extname(f).toLowerCase())
    );
  } catch {
    console.error(`No photo directory at ./${DIR}. Run scripts/fetch-test-photos.ts first.`);
    process.exit(1);
  }
  if (files.length === 0) {
    console.error(`No images in ./${DIR}.`);
    process.exit(1);
  }

  console.log(`=== Vision kill check ===`);
  console.log(`provider : ${process.env.VISION_PROVIDER ?? "anthropic"}`);
  console.log(`model    : ${visionModel()}`);
  console.log(`photos   : ${files.length} in ./${DIR}`);
  console.log(`table    : ${LISTED_BRANDS.length} listed brands`);
  console.log("");

  const rows: Row[] = [];

  for (const file of files) {
    const expected = expectedFromName(file);
    const ext = extname(file).toLowerCase();
    const raw = readFileSync(join(DIR, file));
    let row: Row;

    try {
      // Same normalisation the app uses, so the check measures the real path.
      const media = sniffMediaType(MEDIA[ext], raw);
      if (!media) throw new Error(`unrecognised image type: ${ext}`);
      const img = await normaliseImage(raw);
      const r = await identifyProduct(img.base64, img.mediaType);
      const shown = r.match;
      // Company/ticker are "correct" when the app surfaced the expected company.
      const isNone = expected.toUpperCase() === "NONE";
      const wantId = isNone ? null : expected;
      const shownId = shown?.coingeckoId ?? null;
      row = {
        file,
        expected,
        gotBrand: r.brand,
        gotProduct: r.product,
        matchId: shownId,
        closestId: r.closest?.coingeckoId ?? null,
        confidence: r.confidence,
        reason: r.reason,
        shown: shown ? `${shown.brand} / ${shown.usTicker} / ${shown.xStockSymbol}` : null,
        companyOk: isNone ? shownId === null : shownId === wantId,
        tickerOk: isNone ? shownId === null : shownId === wantId,
      };
    } catch (e) {
      row = {
        file,
        expected,
        gotBrand: "-",
        gotProduct: "-",
        matchId: null,
        closestId: null,
        confidence: 0,
        reason: "",
        shown: null,
        companyOk: false,
        tickerOk: false,
        error: e instanceof Error ? e.message : String(e),
      };
    }
    rows.push(row);
    const mark = row.companyOk ? "OK  " : "MISS";
    console.log(
      `[${mark}] ${file}\n` +
        `        expected=${expected}  saw="${row.gotBrand}"  shown=${row.shown ?? "not listed"}` +
        (row.error ? `\n        ERROR: ${row.error}` : "")
    );
  }

  const n = rows.length;
  const companyHits = rows.filter((r) => r.companyOk).length;
  const errors = rows.filter((r) => r.error).length;
  const listed = rows.filter((r) => r.expected.toUpperCase() !== "NONE");
  const unlisted = rows.filter((r) => r.expected.toUpperCase() === "NONE");
  const falsePositives = unlisted.filter((r) => r.matchId !== null).length;

  const pct = (a: number, b: number) => (b === 0 ? "n/a" : `${((a / b) * 100).toFixed(1)}%`);

  console.log("");
  console.log("=== Results ===");
  console.log(`photos                 : ${n}`);
  console.log(`parent company correct : ${companyHits}/${n}  = ${pct(companyHits, n)}`);
  console.log(`ticker correct         : ${rows.filter((r) => r.tickerOk).length}/${n}  = ${pct(rows.filter((r) => r.tickerOk).length, n)}`);
  console.log(`  of listed brands     : ${companyHits - (unlisted.length - falsePositives)}/${listed.length}`);
  console.log(`false "listed" on unlisted brands : ${falsePositives}/${unlisted.length} = ${pct(falsePositives, unlisted.length)}`);
  console.log(`provider errors        : ${errors}/${n}`);
  console.log("");

  const score = companyHits / n;
  const passes = score >= 0.7;
  console.log(`GATE (>=70% parent company): ${passes ? "PASS" : "FAIL"}  (${pct(companyHits, n)})`);
  if (!passes) {
    console.log("BELOW 70% — stop and report to the builder before building further.");
  }
  if (falsePositives > 0) {
    console.log(
      `WARNING: ${falsePositives} unlisted brand(s) were matched to a listed company. ` +
        `A wrong buy is worse than an honest "not listed".`
    );
  }
  if (errors > 0) {
    console.log(`WARNING: ${errors} provider error(s) — accuracy is understated by these.`);
  }

  if (JSON_OUT) {
    // Create the parent directory: callers often pass a path that doesn't exist yet.
    const dir = JSON_OUT.includes("/") ? JSON_OUT.slice(0, JSON_OUT.lastIndexOf("/")) : ".";
    if (dir && dir !== ".") mkdirSync(dir, { recursive: true });
    writeFileSync(
      JSON_OUT,
      JSON.stringify(
        {
          model: visionModel(),
          provider: process.env.VISION_PROVIDER ?? "anthropic",
          photos: n,
          companyCorrect: companyHits,
          tickerCorrect: rows.filter((r) => r.tickerOk).length,
          falsePositives,
          errors,
          pass: passes,
          rows,
        },
        null,
        2
      )
    );
    console.log(`\nWrote ${JSON_OUT}`);
  }

  process.exitCode = passes ? 0 : 2;
}

main().catch((e) => {
  console.error("ERROR:", e instanceof Error ? e.message : e);
  process.exit(1);
});
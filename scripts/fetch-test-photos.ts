/**
 * Fetch the 30 kill-check photos from the web.
 *
 *   npx tsx scripts/fetch-test-photos.ts
 *
 * Writes ./test-photos/<slug>__<expected>.<ext>, which is the ground truth the
 * kill-check reads back from the filename. `<expected>` is a CoinGecko id from
 * the curated table, or NONE for a brand that is deliberately not tokenized
 * (the honest-fallback case).
 *
 * Sources, in order:
 *   1. Openverse (aggregates Flickr/Wikimedia CC images). Needs a browser-ish
 *      User-Agent; it returns 504 without one.
 *   2. Wikipedia's lead image for the article (REST summary endpoint).
 *
 * NOTE: these are clean web product shots. Real photos are messier, so this
 * measures an optimistic upper bound on accuracy — see the kill-check notes.
 * Files land in ./test-photos, which .gitignore excludes.
 */
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const OUT = "test-photos";
const UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36";

/** query, expected (coingecko id or NONE), short slug */
const WANTED: Array<[string, string, string]> = [
  // --- listed brands (23 in the table) ---
  ["iphone apple smartphone", "apple-xstock", "iphone"],
  ["macbook apple laptop", "apple-xstock", "macbook"],
  ["xbox microsoft console", "microsoft-xstock", "xbox"],
  ["nvidia geforce graphics card", "nvidia-xstock", "geforce"],
  ["intel core processor chip", "intel-xstock", "intel-cpu"],
  ["coca cola can", "coca-cola-xstock", "coke-can"],
  ["coca cola bottle", "coca-cola-xstock", "coke-bottle"],
  ["pepsi bottle", "pepsico-xstock", "pepsi"],
  ["lays chips bag package logo", "pepsico-xstock", "lays-bag"],
  ["mcdonalds restaurant sign", "mcdonald-s-xstock", "mcdonalds"],
  ["gillette razor", "procter-gamble-xstock", "gillette"],
  ["tide detergent", "procter-gamble-xstock", "tide"],
  ["tesla car", "tesla-xstock", "tesla-car"],
  ["tesla model 3", "tesla-xstock", "tesla-model3"],
  ["amazon echo alexa", "amazon-xstock", "echo"],
  ["kindle amazon ereader", "amazon-xstock", "kindle"],
  ["netflix logo", "netflix-xstock", "netflix"],
  ["visa credit card", "visa-xstock", "visa-card"],
  ["mastercard credit card", "mastercard-xstock", "mastercard-card"],
  ["pfizer medicine box", "pfizer-xstock", "pfizer"],
  ["ozempic pen box", "novo-nordisk-xstock", "ozempic"],
  ["home depot store", "home-depot-xstock", "homedepot"],
  ["abbott pediasure", "abbott-xstock", "abbott"],

  // --- deliberately NOT tokenized: must produce an honest "not listed" ---
  ["amul butter", "NONE", "amul"],
  ["amul milk packet", "NONE", "amul-milk"],
  ["parle g biscuits", "NONE", "parleg"],
  ["maggi noodles nestle india", "NONE", "maggi"],
  ["patanjali product", "NONE", "patanjali"],
  ["tata tea packet", "NONE", "tata-tea"],
  ["britannia biscuits", "NONE", "britannia"],
  ["dabur honey", "NONE", "dabur"],
];

type Found = { buf: Buffer; url: string; ext: string };

function extFrom(contentType: string, url: string): string {
  const ct = contentType.toLowerCase();
  if (ct.includes("png")) return ".png";
  if (ct.includes("webp")) return ".webp";
  if (ct.includes("gif")) return ".gif";
  if (ct.includes("jpeg") || ct.includes("jpg")) return ".jpg";
  const m = url.toLowerCase().match(/\.(jpe?g|png|webp|gif)(?:$|\?)/);
  return m ? `.${m[1] === "jpeg" ? "jpg" : m[1]}` : ".jpg";
}

async function fetchBuf(url: string, timeoutMs = 12_000): Promise<Found | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, accept: "image/*,*/*" },
      signal: AbortSignal.timeout(timeoutMs),
      redirect: "follow",
    });
    if (!res.ok) return null;
    const ct = res.headers.get("content-type") ?? "";
    if (!ct.startsWith("image/")) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    // Guard against error pages and tiny placeholder images.
    if (buf.length < 8_000) return null;
    return { buf, url, ext: extFrom(ct, url) };
  } catch {
    return null;
  }
}

/** Openverse search; retries because it intermittently returns 504. */
async function fromOpenverse(query: string): Promise<Found | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const url =
        `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}` +
        `&page_size=8&license_type=all&mature=false`;
      const res = await fetch(url, {
        headers: { "User-Agent": UA, accept: "application/json" },
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
        continue;
      }
      const data = (await res.json()) as {
        results?: Array<{ url?: string; thumbnail?: string; width?: number; height?: number }>;
      };
      // Try each candidate until one yields a real, reasonably sized image.
      for (const r of data.results ?? []) {
        const candidates = [r.url, r.thumbnail].filter(Boolean) as string[];
        for (const c of candidates) {
          const got = await fetchBuf(c);
          if (got) return got;
        }
      }
      return null;
    } catch {
      await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
    }
  }
  return null;
}

/** Wikipedia's lead image for a search term. */
async function fromWikipedia(query: string): Promise<Found | null> {
  try {
    // Search first, then take that article's lead image.
    const s = await fetch(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        query
      )}&srlimit=1&format=json&origin=*`,
      { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(20_000) }
    );
    if (!s.ok) return null;
    const sd = (await s.json()) as { query?: { search?: Array<{ title: string }> } };
    const title = sd.query?.search?.[0]?.title;
    if (!title) return null;

    const sum = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
      { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(20_000) }
    );
    if (!sum.ok) return null;
    const j = (await sum.json()) as {
      originalimage?: { source?: string };
      thumbnail?: { source?: string };
    };
    const src = j.originalimage?.source ?? j.thumbnail?.source;
    if (!src) return null;
    return await fetchBuf(src);
  } catch {
    return null;
  }
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  // Overall budget: this script is resumable (it skips files already on disk),
  // so if it runs out of time, just run it again.
  const deadline = Date.now() + 420_000;
  console.log(`Fetching ${WANTED.length} photos into ./${OUT} ...\n`);

  const failed: string[] = [];
  let ok = 0;
  let ranOut = false;

  for (const [query, expected, slug] of WANTED) {
    const stem = `${slug}__${expected}`;
    const already = [".jpg", ".png", ".webp", ".gif"].find((e) =>
      existsSync(join(OUT, stem + e))
    );
    if (already) {
      console.log(`  skip  ${stem}${already} (already present)`);
      ok++;
      continue;
    }

    if (Date.now() > deadline) {
      ranOut = true;
      failed.push(`${query} (not attempted — out of time)`);
      continue;
    }

    let got = await fromOpenverse(query);
    let via = "openverse";
    if (!got) {
      got = await fromWikipedia(query);
      via = "wikipedia";
    }

    if (!got) {
      console.log(`  FAIL  ${query}`);
      failed.push(query);
      continue;
    }

    const file = join(OUT, stem + got.ext);
    writeFileSync(file, got.buf);
    ok++;
    console.log(
      `  ok    ${stem}${got.ext}  ${(got.buf.length / 1024).toFixed(0)} KB  via ${via}`
    );
    // Be polite to the free endpoints.
    await new Promise((r) => setTimeout(r, 400));
  }

  console.log(`\n=== ${ok}/${WANTED.length} photos fetched ===`);
  if (failed.length) {
    console.log(
      ranOut
        ? "Out of time — this script is resumable, run it again to continue:"
        : "Failed queries (add your own photo or adjust the query):"
    );
    for (const f of failed) console.log(`  - ${f}`);
  }
  console.log("\nNext: npx tsx scripts/vision-killcheck.ts");
}

main().catch((e) => {
  console.error("ERROR:", e instanceof Error ? e.message : e);
  process.exit(1);
});
/**
 * /own/[ticker] — the human-facing share page.
 *
 * Two jobs:
 *   1. It is the URL a person shares. Blink clients read the `actions.json`
 *      rules, see this path maps to /api/actions/buy, and unfurl it as a buy
 *      button on X.
 *   2. Opened in a normal browser it is a readable page rather than raw JSON,
 *      so the link works whether or not the reader has a Blink-aware client.
 *
 * The ticker is validated against the curated table before anything renders, so
 * this page can only ever describe a real listed brand.
 *
 * In the taste this is the same white page as the app — no card, a gradient
 * mark, a large wordmark, and one filled pill. It is a stranger's first look at
 * the product, so it carries the identity rather than a form.
 */

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LISTED_BRANDS } from "@/lib/tickers";

/** Only the curated tickers are valid paths. Everything else 404s. */
export function generateStaticParams() {
  return LISTED_BRANDS.map((b) => ({ ticker: b.usTicker }));
}

function brandFor(ticker: string) {
  return (
    LISTED_BRANDS.find((b) => b.usTicker.toUpperCase() === ticker.toUpperCase()) ??
    null
  );
}

export async function generateMetadata({
  params,
}: PageProps<"/own/[ticker]">): Promise<Metadata> {
  const { ticker } = await params;
  const brand = brandFor(ticker);
  if (!brand) return { title: "Not listed — Shareshot" };

  const title = `Own ₹50 of ${brand.brand} — Shareshot`;
  const description = `${brand.brand} (${brand.parentCompany}, ${brand.usTicker}) as a tokenized stock on Solana. Works at any hour, even while Nasdaq is closed.`;

  return {
    title,
    description,
    openGraph: { title, description, type: "website" },
    other: {
      // Blink clients look for the action URL; web crawlers just read OG tags.
      "twitter:card": "summary_large_image",
    },
  };
}

export default async function OwnPage({ params }: PageProps<"/own/[ticker]">) {
  const { ticker } = await params;
  const brand = brandFor(ticker);
  if (!brand) notFound();

  return (
    <main className="flex flex-1 flex-col items-center px-5 py-10 md:px-8">
      <div className="w-full max-w-md lg:max-w-[720px]">
        <div className="flex items-center justify-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/mark.svg" alt="" width={22} height={22} />
          <span className="text-[15px] font-medium tracking-[-0.01em] text-ink">
            Shareshot
          </span>
        </div>

        {/*
          One object: the brand, at focal scale. It is the only large thing on
          the page, so the eye has nowhere else to go.
        */}
        <h1 className="iris mt-16 text-center text-[52px] font-medium leading-[0.98] tracking-[-0.03em] lg:text-[68px]"
            style={{
              backgroundImage:
                "linear-gradient(100deg, var(--ir-1), var(--ir-2) 38%, var(--ir-3) 68%, var(--ir-4))",
              WebkitBackgroundClip: "text",
              backgroundClip: "text",
              color: "transparent",
            }}>
          {brand.brand}
        </h1>
        <p className="caption mt-5 text-center">
          {brand.usTicker} on Solana · works any hour
        </p>

        <div className="shimmer mt-12" aria-hidden />

        <a
          href={`/api/actions/buy?ticker=${brand.usTicker}`}
          className="action mt-12 block w-full px-6 py-5 text-center text-[17px]"
        >
          Own ₹50
        </a>

        <p className="credit mt-14 text-center">Data by Coingecko API</p>
      </div>
    </main>
  );
}

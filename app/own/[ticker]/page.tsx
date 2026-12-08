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
 * In the taste this is a paper page, not a bronze one: a stranger may open this
 * link cold. The rules say cyan is never used on white (1.99:1), so the accent
 * here is blue #115ef3 (5.36:1) and the action is ink — fal's third button.
 */

import type { Metadata } from "next";
import Link from "next/link";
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
    <main className="flex flex-1 flex-col items-center bg-paper px-5 py-12 text-ink md:px-8">
      <div className="w-full max-w-md lg:max-w-[760px]">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden
            className="grid h-7 w-7 place-items-center rounded-[2px] bg-link text-[15px] font-semibold leading-none text-paper"
          >
            S
          </span>
          <span className="hud text-muted">Shareshot</span>
        </div>

        <h1 className="mt-9 text-[36px] font-medium leading-[1.02] tracking-[-0.025em] lg:text-[46px]">
          Own ₹50 of {brand.brand}
        </h1>
        <p className="prose-serif mt-4 max-w-[52ch] text-[17px] leading-[1.55] lg:text-[19px]">
          {brand.parentCompany} ({brand.usTicker}) as a tokenized stock on Solana,
          bought with USDC in one tap. Works any hour, even while Nasdaq is closed.
        </p>

        <div className="tape-ink mt-7 h-px w-full" aria-hidden />

        <a
          href={`/api/actions/buy?ticker=${brand.usTicker}`}
          className="action-ink on-paper mt-7 block w-full px-6 py-4 text-center text-[16px] font-medium lg:py-5 lg:text-[17px]"
        >
          Open the buy action
        </a>

        <p className="mt-4 text-[13px] leading-relaxed text-muted">
          Shared from X? Blink-aware clients open the buy flow directly. Otherwise
          this button shows the action metadata.
        </p>

        <Link
          href="/"
          className="mt-9 inline-block text-[14px] font-medium text-link underline underline-offset-4"
        >
          Snap something you own →
        </Link>

        <footer className="hud mt-12 flex items-center gap-3 text-muted">
          <span className="h-2 w-2 shrink-0 rounded-full bg-link" aria-hidden />
          Data by Coingecko API
        </footer>
      </div>
    </main>
  );
}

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
    <main className="flex flex-1 flex-col items-center px-5 py-10 md:px-8">
      <div className="w-full max-w-md lg:max-w-[720px]">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden
            className="brand-gradient grid h-8 w-8 place-items-center rounded-[22px] text-[15px] font-semibold leading-none text-white"
          >
            S
          </span>
          <span className="text-[17px] font-semibold tracking-[-0.01em] text-ink">
            Shareshot
          </span>
        </div>

        <h1 className="mt-9 text-[36px] font-normal leading-[1.14] tracking-[-0.02em] text-ink text-balance lg:text-[46px]">
          Own ₹50 of {brand.brand}
        </h1>
        <p className="mt-5 max-w-[52ch] text-[17px] leading-[1.45] text-ink2 lg:text-[19px]">
          {brand.parentCompany} ({brand.usTicker}) as a tokenized stock on Solana,
          bought with USDC in one tap. Works any hour, even while Nasdaq is closed.
        </p>

        <a
          href={`/api/actions/buy?ticker=${brand.usTicker}`}
          className="action mt-8 block w-full px-6 py-5 text-center text-[17px]"
        >
          Open the buy action
        </a>

        <p className="mt-4 text-[13px] leading-relaxed text-soft">
          Shared from X? Blink-aware clients open the buy flow directly. Otherwise
          this button shows the action metadata.
        </p>

        <Link
          href="/"
          className="action-quiet mt-8 inline-block text-[15px]"
        >
          Snap something you own →
        </Link>

        <footer className="mt-12 border-t border-line pt-4">
          <p className="hud text-soft2">Data by Coingecko API</p>
        </footer>
      </div>
    </main>
  );
}

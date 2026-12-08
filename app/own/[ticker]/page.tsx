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
    <main className="flex flex-1 flex-col items-center px-5 py-12">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-violet-500 text-sm font-bold text-white">
            S
          </span>
          <span className="text-lg font-semibold tracking-tight">Shareshot</span>
        </div>

        <h1 className="mt-8 text-3xl font-semibold leading-tight tracking-tight">
          Own ₹50 of {brand.brand}
        </h1>
        <p className="mt-3 text-zinc-400">
          {brand.parentCompany} ({brand.usTicker}) as a tokenized stock on Solana,
          bought with USDC in one tap. Works any hour, even while Nasdaq is closed.
        </p>

        <a
          href={`/api/actions/buy?ticker=${brand.usTicker}`}
          className="mt-8 inline-block w-full rounded-2xl bg-violet-600 px-6 py-4 text-center text-base font-semibold text-white shadow-lg shadow-violet-900/40"
        >
          Open the buy action
        </a>

        <p className="mt-4 text-xs text-zinc-500">
          Shared from X? Blink-aware clients open the buy flow directly. Otherwise
          this button shows the action metadata.
        </p>

        <Link
          href="/"
          className="mt-8 inline-block text-sm font-medium text-violet-300 underline underline-offset-4"
        >
          Snap something you own →
        </Link>

        <footer className="mt-12 text-xs text-zinc-500">Data by Coingecko API</footer>
      </div>
    </main>
  );
}

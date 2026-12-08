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
 * This is a stranger's first look at the app — it is what a shared link opens —
 * so it carries the same viewfinder chrome as the capture screen.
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
        <div className="flex items-center gap-2.5">
          <span className="vf vf-sm grid h-7 w-7 place-items-center" aria-hidden>
            <span className="hud font-semibold text-bracket">S</span>
          </span>
          <span className="hud text-zinc-300">Shareshot</span>
        </div>

        <h1 className="mt-9 text-3xl font-semibold leading-[1.1] tracking-tight">
          Own ₹50 of {brand.brand}
        </h1>
        <p className="mt-4 leading-relaxed text-zinc-400">
          {brand.parentCompany} ({brand.usTicker}) as a tokenized stock on Solana,
          bought with USDC in one tap. Works any hour, even while Nasdaq is closed.
        </p>

        <a
          href={`/api/actions/buy?ticker=${brand.usTicker}`}
          className="mt-9 block w-full rounded-md bg-bracket px-6 py-4 text-center text-base font-semibold text-ink transition active:scale-[0.99]"
        >
          Open the buy action
        </a>

        <p className="mt-4 text-xs leading-relaxed text-zinc-400">
          Shared from X? Blink-aware clients open the buy flow directly. Otherwise
          this button shows the action metadata.
        </p>

        <Link
          href="/"
          className="hud mt-9 inline-block text-bracket underline underline-offset-4"
        >
          Snap something you own →
        </Link>

        <footer className="hud mt-12 text-zinc-400">Data by Coingecko API</footer>
      </div>
    </main>
  );
}

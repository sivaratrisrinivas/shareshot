import { Suspense } from "react";
import { io } from "next/cache";
import { marketSession } from "@/lib/market";
import SnapLauncher from "./snap-launcher";

/**
 * Market badge. Reads the current time, so under Cache Components it must be
 * request-time: `await io()` suspends during prerendering and keeps the read
 * out of the static shell. Wrapped in <Suspense> by the page.
 *
 * NOTE: `cacheComponents` is on in next.config.ts, so no `export const dynamic`
 * anywhere — that segment config was removed in Next 16.
 */
async function MarketBadge() {
  await io();
  const session = marketSession();

  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-medium ${
        session.open
          ? "bg-emerald-500/15 text-emerald-300"
          : "bg-amber-500/15 text-amber-300"
      }`}
      title={`New York time ${session.nyTime} · ${session.nyDate}`}
    >
      {session.open ? "Nasdaq open" : "Nasdaq closed \u{1F319}"} — you can still buy
    </span>
  );
}

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center px-5 pb-12 pt-8">
      <div className="w-full max-w-md flex flex-1 flex-col">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-violet-500 text-sm font-bold text-white">
              S
            </span>
            <span className="text-lg font-semibold tracking-tight">Shareshot</span>
          </div>
          <Suspense
            fallback={
              <span className="rounded-full bg-zinc-500/15 px-3 py-1 text-xs font-medium text-zinc-400">
                Checking US market…
              </span>
            }
          >
            <MarketBadge />
          </Suspense>
        </header>

        <div className="mt-14 flex flex-1 flex-col justify-center text-center">
          <h1 className="text-4xl font-semibold leading-tight tracking-tight">
            Snap it, own it.
          </h1>
          <p className="mx-auto mt-4 max-w-sm text-balance text-zinc-400">
            Point your camera at anything you own and own a slice of the company
            that made it — as a tokenized stock on Solana, at any hour.
          </p>

          <SnapLauncher />

          <p className="mt-6 text-xs text-zinc-500">
            Works 24/7, even when the US market is closed.
          </p>
        </div>

        <footer className="mt-12 text-center text-xs text-zinc-500">
          Data by Coingecko API
        </footer>
      </div>
    </main>
  );
}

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
 *
 * This one is NOT set in the `.hud` readout style, deliberately: `.hud` is 10px
 * uppercase mono, which would pull the demo script's key callout ("Nasdaq
 * closed — you can still buy") down to footer weight. It keeps a readable size
 * and sentence case; only the signal dot borrows the readout language.
 */
async function MarketBadge() {
  await io();
  const session = marketSession();

  return (
    <span
      className="flex max-w-[62%] items-center gap-1.5 text-right text-[11px] font-medium leading-tight text-zinc-300"
      title={`New York time ${session.nyTime} · ${session.nyDate}`}
    >
      <span
        aria-hidden
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
          session.open ? "bg-emerald-400" : "bg-bracket"
        }`}
      />
      {/* The brief's section 5 wording for this badge, kept verbatim. */}
      <span className="text-balance">
        {session.open ? "Nasdaq open" : "Nasdaq closed \u{1F319}"} — you can
        still buy
      </span>
    </span>
  );
}

/** The wordmark: a bracketed S, the app's own chrome in miniature. */
function Wordmark() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="vf vf-sm grid h-7 w-7 place-items-center" aria-hidden>
        <span className="hud font-semibold text-bracket">S</span>
      </span>
      <span className="hud text-zinc-300">Shareshot</span>
    </div>
  );
}

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center px-5 pb-12 pt-8">
      <div className="flex w-full max-w-md flex-1 flex-col">
        <header className="flex items-center justify-between">
          <Wordmark />
          <Suspense
            fallback={
              <span className="hud text-zinc-400">Checking market…</span>
            }
          >
            <MarketBadge />
          </Suspense>
        </header>

        <div className="mt-12 flex flex-1 flex-col justify-center">
          <h1 className="text-4xl font-semibold leading-[1.08] tracking-tight text-balance">
            Snap it, own it.
          </h1>
          <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-zinc-400">
            Point your camera at anything you own, and own a slice of the
            company that made it — as a tokenized stock on Solana.
          </p>

          <SnapLauncher />

          <p className="hud mt-6 text-center text-zinc-400">
            Works 24/7 · even when Nasdaq is closed
          </p>
        </div>

        <footer className="hud mt-12 text-center text-zinc-400">
          Data by Coingecko API
        </footer>
      </div>
    </main>
  );
}

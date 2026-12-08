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
 * The copy is the brief's section 5 wording, verbatim. It is set at a readable
 * size rather than as a 9px readout, because it carries the demo's whole claim.
 */
async function MarketBadge() {
  await io();
  const session = marketSession();

  return (
    <span
      className="flex max-w-[60%] items-center justify-end gap-2 text-right text-[12px] font-medium leading-tight text-signal"
      title={`New York time ${session.nyTime} · ${session.nyDate}`}
    >
      <span
        aria-hidden
        className={`h-2 w-2 shrink-0 rounded-full ${
          session.open ? "bg-[#7bff9e]" : "bg-action"
        }`}
      />
      <span className="text-balance">
        {session.open ? "Nasdaq open" : "Nasdaq closed \u{1F319}"} — you can
        still buy
      </span>
    </span>
  );
}

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center px-5 pb-12 pt-8">
      <div className="flex w-full max-w-md flex-1 flex-col">
        <header className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            {/* The mark: a chip of cyan on the bronze, upstream of the wordmark. */}
            <span
              aria-hidden
              className="grid h-7 w-7 place-items-center rounded-[2px] bg-signal text-[15px] font-semibold leading-none text-ink"
            >
              S
            </span>
            <span className="text-[15px] font-medium tracking-[-0.02em] text-signal">
              Shareshot
            </span>
          </div>
          <Suspense
            fallback={
              <span className="hud text-signalsof">Checking market…</span>
            }
          >
            <MarketBadge />
          </Suspense>
        </header>

        <div className="mt-10 flex flex-1 flex-col">
          {/*
            The hero. The rail is the taste's signature: one hairline of colour
            down the left edge, cut 6 : 2.6 : 2. It is the only lilac and blue
            in the app's chrome, which is what makes it read as the same hand
            that made the reference.
          */}
          <div className="flex gap-5">
            <span className="rail mt-2 shrink-0 self-stretch" aria-hidden>
              <i style={{ background: "var(--lilac)" }} />
              <i style={{ background: "var(--paper)" }} />
              <i style={{ background: "var(--link)" }} />
            </span>

            <div className="min-w-0">
              <h1 className="text-[42px] font-medium leading-[0.95] tracking-[-0.025em] text-signal text-balance">
                Snap it, own it.
              </h1>
              <p className="prose-serif mt-5 max-w-[34ch] text-[17px] leading-[1.55] text-signal">
                Point your camera at anything you own, and own a slice of the
                company that made it — as a tokenized stock on Solana.
              </p>
            </div>
          </div>

          <SnapLauncher />

          <p className="hud mt-7 text-center text-signalsof">
            Works 24/7 · even when Nasdaq is closed
          </p>
        </div>

        <footer className="mt-12">
          <div className="tape h-px w-full" aria-hidden />
          <p className="hud mt-3 text-center text-signalsof">
            Data by Coingecko API
          </p>
        </footer>
      </div>
    </main>
  );
}

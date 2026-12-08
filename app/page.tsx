import { Suspense } from "react";
import { io } from "next/cache";
import { marketSession } from "@/lib/market";
import SnapLauncher from "./snap-launcher";

/**
 * Market badge: a status dot and a line, no pill, no border.
 *
 * Reads the current time, so under Cache Components it must be request-time:
 * `await io()` suspends during prerendering and keeps the read out of the static
 * shell. Wrapped in <Suspense> by the page.
 *
 * NOTE: `cacheComponents` is on in next.config.ts, so no `export const dynamic`
 * anywhere — that segment config was removed in Next 16.
 *
 * The copy is the brief's section 5 wording, verbatim.
 */
async function MarketBadge() {
  await io();
  const session = marketSession();

  return (
    <span
      className="flex max-w-[62%] items-baseline gap-2 text-right text-[13px] font-medium leading-tight text-ink2"
      title={`New York time ${session.nyTime} · ${session.nyDate}`}
    >
      {/*
        The dot sits INSIDE the text so it cannot detach: as a sibling of a
        wrapping span it stayed on the first line while the text moved to the
        second, which read as a stray dot floating in the header.
      */}
      <span className="text-balance">
        <span
          aria-hidden
          className={`mr-1.5 inline-block h-2 w-2 shrink-0 rounded-full align-middle ${
            session.open ? "bg-up" : "bg-pill"
          }`}
        />
        {session.open ? "Nasdaq open" : "Nasdaq closed \u{1F319}"} — you can
        still buy
      </span>
    </span>
  );
}

/** The mark: the one place the gradient appears, as a container. */
function Mark() {
  return (
    <span
      aria-hidden
      className="brand-gradient grid h-8 w-8 place-items-center rounded-[22px] text-[15px] font-semibold leading-none text-white"
    >
      S
    </span>
  );
}

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center px-5 pb-10 pt-6 md:px-8">
      {/*
        The shell: phone-width through the small tablets, then it opens out on
        web so the page is a composition rather than a strip down the middle.
      */}
      <div className="flex w-full max-w-md flex-1 flex-col sm:max-w-lg md:max-w-2xl lg:max-w-[1024px]">
        <header className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Mark />
            <span className="text-[17px] font-semibold tracking-[-0.01em] text-ink">
              Shareshot
            </span>
          </div>
          <Suspense
            fallback={<span className="hud text-soft2">Checking market…</span>}
          >
            <MarketBadge />
          </Suspense>
        </header>

        <div className="mt-10 flex flex-1 flex-col">
          {/* The hero: display type, air, and no box around anything. */}
          <div className="lg:max-w-[620px]">
            <h1 className="text-[40px] font-normal leading-[1.14] tracking-[-0.02em] text-ink text-balance lg:text-[52px]">
              Snap it, own it.
            </h1>
            <p className="mt-5 max-w-[34ch] text-[17px] leading-[1.45] text-ink2 lg:text-[19px]">
              Point your camera at anything you own, and own a slice of the
              company that made it — as a tokenized stock on Solana.
            </p>
          </div>

          <div className="mt-10 flex flex-1 flex-col lg:mt-14">
            <SnapLauncher />
            <p className="mt-7 text-center text-[13px] text-soft lg:text-left">
              Works 24/7 · even when Nasdaq is closed
            </p>
          </div>
        </div>

        <footer className="mt-12 border-t border-line pt-4">
          <p className="hud text-soft2">Data by Coingecko API</p>
        </footer>
      </div>
    </main>
  );
}

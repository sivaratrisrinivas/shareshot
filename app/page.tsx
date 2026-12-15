import { Suspense } from "react";
import { io } from "next/cache";
import { marketSession } from "@/lib/market";
import SnapLauncher from "./snap-launcher";

/**
 * The market state, as one line of 12px grey.
 *
 * It is deliberately NOT a focal element: the screen has exactly one of those
 * (the orb). Everything that is context rather than the thing you act on is set
 * at the same small size so the hierarchy is unambiguous.
 *
 * Reads the current time, so under Cache Components it must be request-time:
 * `await io()` suspends during prerendering and keeps the read out of the static
 * shell. Wrapped in <Suspense> by the page.
 *
 * NOTE: `cacheComponents` is on in next.config.ts, so no `export const dynamic`
 * anywhere — that segment config was removed in Next 16.
 *
 * The copy names which session is running, because since 6 December 2026
 * "Nasdaq open" and "Nasdaq closed" are both too coarse to be true: Nasdaq
 * trades 23 hours a day and still stops for the weekend. Saying which
 * session it is also says more about what the app does than a bare
 * open/closed ever did.
 */
async function MarketLine() {
  await io();
  const session = marketSession();

  const label = session.open
    ? `Nasdaq ${session.session} session`
    : session.session === "weekend"
      ? "Nasdaq shut for the weekend"
      : session.session === "holiday"
        ? "Nasdaq shut for the holiday"
        : "Nasdaq on a short break";

  return (
    <span
      className="caption text-center"
      title={`New York time ${session.nyTime} · ${session.nyDate}`}
    >
      <span
        aria-hidden
        className={`mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle ${
          session.open ? "bg-up" : "bg-iris"
        }`}
        style={session.open ? undefined : { background: "var(--ir-2)" }}
      />
      {label} — you can still buy
    </span>
  );
}

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center px-6 pb-5 pt-4">
      <div className="flex w-full max-w-md flex-1 flex-col sm:max-w-lg md:max-w-2xl lg:max-w-[1024px]">
        {/*
          The wordmark is the only thing at the top, and there is nothing else
          up here to compete with it — no badge, no nav, no secondary action.
        */}
        <div className="flex items-center justify-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/mark.png" alt="" width={22} height={22} />
          <span className="text-[15px] font-medium tracking-[-0.01em] text-ink">
            Shareshot
          </span>
        </div>

        {/*
          The screen is one object. It sits optically centred, and the only
          other things on the page are the instruction and the market line —
          both 12px, both grey.

          Centred as a BLOCK, not by a stretched child: `my-auto` absorbs the
          free space around the whole group when there is room, and collapses
          to zero when there isn't, so a tall result scrolls from its own top
          instead of being pinned to the foot of the viewport.
        */}
        <div className="my-auto flex flex-col items-center">
          <SnapLauncher />

          {/*
            The two quiet lines sit together at the foot of the screen, well away
            from the object, so they read as context rather than as part of it.

            They are STICKY so that the credit never leaves the screen: once a
            result makes the page taller than the viewport, these lines pin to
            the bottom edge instead of scrolling away with the end of the card.
            Short screens — including every idle screen — are unaffected, because
            their in-flow position is already above the fold.

            `self-stretch` is load-bearing: the parent centres its children, which
            shrink-wraps them, so without it the band would be only as wide as the
            market line and the card would show through on both flanks. `self-stretch`
            plus the negative horizontal margins gives a full-bleed band; `bg-ground`
            is the opaque part and `.credit-band`'s ramp fades what slides under it.
          */}
          <div className="credit-band sticky bottom-0 z-10 -mx-6 mt-8 [@media(max-height:600px)]:mt-5 flex flex-col items-center gap-2 self-stretch bg-ground px-6 pt-1.5 pb-1">
            <Suspense fallback={<span className="caption">Checking market…</span>}>
              <MarketLine />
            </Suspense>
            <p className="credit">Data by Coingecko API</p>
          </div>
        </div>
      </div>
    </main>
  );
}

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
 * The copy is the brief's section 5 wording, verbatim.
 */
async function MarketLine() {
  await io();
  const session = marketSession();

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
      {session.open ? "Nasdaq open" : "Nasdaq closed \u{1F319}"} — you can still
      buy
    </span>
  );
}

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center px-6 pb-10 pt-8">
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
        */}
        <div className="flex flex-1 flex-col items-center justify-center">
          <SnapLauncher />

          {/*
            The two quiet lines sit together at the foot of the screen, well away
            from the object, so they read as context rather than as part of it.
          */}
          <div className="mt-12 flex flex-col items-center gap-2">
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

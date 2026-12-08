"use client";

import type { Card, Closest } from "@/lib/result";
import BuyButton from "./buy-button";

/**
 * The result card: what the user sees after a snap.
 *
 * Two shapes come through here, per the brief's demo script:
 *   1. a listed brand -> company, live price and the "what if" line
 *   2. an unlisted brand -> an honest "isn't listed" line plus the closest
 *      same-category company, so the user never hits a dead end
 *
 * Every number is rendered from the API response. When CoinGecko could not
 * supply a value the field reads "unavailable" — it is never shown as zero.
 *
 * Visually it is a price sticker on paper stock: dark ink on white, readouts in
 * mono, and the buy button as the one heavy ink block. The paper is what makes
 * it read as something stuck onto the photo rather than a panel of the app.
 */

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

function money(n: number | null): string {
  return n === null || !Number.isFinite(n) ? "unavailable" : inr.format(n);
}

function pct(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return "";
  return `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;
}

function ago(asOf: number | null): string {
  if (!asOf) return "";
  const mins = Math.round((Date.now() / 1000 - asOf) / 60);
  if (!Number.isFinite(mins) || mins < 0) return "";
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  return hrs < 24 ? `${hrs} h ago` : `${Math.round(hrs / 24)} d ago`;
}

/** Live price block, shared by the main card and the fallback peer. */
function PriceRow({ card }: { card: Card }) {
  const up = (card.whatIf.changePct ?? 0) >= 0;
  return (
    <div className="flex items-end justify-between gap-3">
      <div>
        <div className="text-[28px] font-semibold leading-none tracking-tight">
          {money(card.price.inr)}
        </div>
        <div className="hud mt-1.5 text-ink-2">
          {card.price.usd !== null ? `$${card.price.usd.toFixed(2)} · ` : ""}
          1 {card.xStockSymbol}
          {card.price.asOf ? ` · ${ago(card.price.asOf)}` : ""}
        </div>
      </div>
      {card.whatIf.changePct !== null ? (
        <span
          className={`hud shrink-0 rounded-sm px-1.5 py-1 ${
            up ? "bg-emerald-900/10 text-emerald-800" : "bg-rose-900/10 text-rose-800"
          }`}
        >
          {pct(card.whatIf.changePct)} 1y
        </span>
      ) : null}
    </div>
  );
}

/**
 * The brief's "what if" line, plus the Bitcoin comparison.
 *
 * Deliberately does not insert the identified product into the sentence. The
 * vision model returns a literal description ("MacBook laptop keyboard"), which
 * read as broken grammar once dropped into "Your Rs 5,000 ___, put into Apple
 * stock". The brief's section 5 and the video script both word this line without
 * a product noun, so this follows them rather than the model's phrasing.
 */
function WhatIf({ card }: { card: Card }) {
  const { whatIf } = card;
  if (whatIf.now === null) {
    return (
      <p className="mt-4 text-sm leading-relaxed text-ink-2">
        A year of price history is not available for {card.brand}, so the
        &ldquo;what if&rdquo; comparison cannot be shown honestly.
      </p>
    );
  }

  return (
    <div className="mt-4 border-t border-ink/10 pt-3.5">
      <p className="text-sm leading-relaxed text-ink-2">
        Your {money(whatIf.amountInr)}, put into {card.brand} stock a year ago,
        would be{" "}
        <strong className="font-semibold text-ink">{money(whatIf.now)}</strong>{" "}
        today
        {whatIf.btcNow !== null ? (
          <>
            {" "}
            (Bitcoin:{" "}
            <strong className="font-semibold text-ink">
              {money(whatIf.btcNow)}
            </strong>
            {whatIf.btcChangePct !== null ? (
              <span className="text-ink-2"> {pct(whatIf.btcChangePct)}</span>
            ) : null}
            )
          </>
        ) : null}
      </p>
      <p className="hud mt-2.5 text-ink-2">
        {whatIf.points} daily prices · 365 days · past performance is not a
        forecast
      </p>
    </div>
  );
}

export function ResultCard({
  brand,
  product,
  confidence,
  reason,
  card,
  closest,
  onPickClosest,
}: {
  brand: string;
  product: string;
  confidence: number;
  reason: string;
  card: Card | null;
  closest: Closest | null;
  onPickClosest?: (c: Closest) => void;
}) {
  if (card) {
    return (
      <section className="sticker w-full p-5 text-left">
        <div className="hud flex flex-wrap items-center gap-x-2 gap-y-1 text-ink-2">
          <span className="rounded-sm bg-ink px-1.5 py-0.5 text-paper">
            {card.usTicker}
          </span>
          <span>{card.xStockSymbol} on Solana</span>
        </div>

        <h2 className="mt-3 text-xl font-semibold leading-tight tracking-tight text-ink">
          {brand} → {card.company}
        </h2>
        <p className="mt-1 text-[13px] leading-relaxed text-ink-2">
          Identified as {product || "a product"} ·{" "}
          {Math.round(confidence * 100)}% confidence
          {reason ? ` · ${reason}` : ""}
        </p>

        <div className="mt-4">
          <PriceRow card={card} />
        </div>

        <WhatIf card={card} />

        <BuyButton card={card} />

        <p className="hud mt-3.5 border-t border-ink/10 pt-2.5 text-ink-2">
          Data by Coingecko API
        </p>
      </section>
    );
  }

  // Not tokenized: say so plainly, then offer the closest listed peer.
  return (
    <section className="w-full rounded-md border border-chrome bg-zinc-950/60 p-5 text-left">
      <h2 className="text-lg font-semibold leading-tight tracking-tight text-white">
        {brand === "unknown" ? "No product recognised" : `${brand} isn’t listed.`}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-zinc-400">
        {brand === "unknown"
          ? "Try again with the product filling more of the frame, in good light."
          : `${brand} is not tokenized, so there is no stock to buy. Nothing is hidden here — no token, no price.`}
      </p>

      {closest ? (
        <div className="mt-4 border-t border-chrome pt-4">
          <p className="text-sm leading-relaxed text-zinc-300">
            Closest listed company:{" "}
            <strong className="font-semibold text-white">
              {closest.company}
            </strong>{" "}
            ({closest.usTicker})
          </p>
          {closest.card ? (
            /*
             * A sticker, not a panel — the same rule the main card follows:
             * a live price is always printed on paper. PriceRow's ink colours
             * are only legible there (ink-2 on the dark ground is 2.7:1).
             */
            <div className="sticker mt-4 p-3.5">
              <PriceRow card={closest.card} />
            </div>
          ) : (
            <p className="mt-3 text-xs text-zinc-400">
              Live price unavailable right now.
            </p>
          )}
          {onPickClosest ? (
            <button
              type="button"
              onClick={() => onPickClosest(closest)}
              className="mt-4 w-full rounded-md bg-bracket px-4 py-3 text-sm font-semibold text-ink transition active:scale-[0.99]"
            >
              Show {closest.brand} instead
            </button>
          ) : null}
          <p className="hud mt-3 text-zinc-400">Data by Coingecko API</p>
        </div>
      ) : (
        <p className="mt-4 text-sm leading-relaxed text-zinc-400">
          No same-category company is in the listed set either.
        </p>
      )}
    </section>
  );
}

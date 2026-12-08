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
        <div className="text-2xl font-semibold tracking-tight">
          {money(card.price.inr)}
        </div>
        <div className="mt-0.5 text-xs text-zinc-500">
          {card.price.usd !== null
            ? `$${card.price.usd.toFixed(2)} · `
            : ""}
          1 {card.xStockSymbol}
          {card.price.asOf ? ` · ${ago(card.price.asOf)}` : ""}
        </div>
      </div>
      {card.whatIf.changePct !== null ? (
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
            up ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300"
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
      <p className="mt-4 text-sm leading-relaxed text-zinc-400">
        A year of price history is not available for {card.brand}, so the
        &ldquo;what if&rdquo; comparison cannot be shown honestly.
      </p>
    );
  }

  return (
    <div className="mt-4 rounded-xl bg-zinc-900/60 p-3.5">
      <p className="text-sm leading-relaxed text-zinc-300">
        Your {money(whatIf.amountInr)}, put into {card.brand} stock a year ago,
        would be{" "}
        <strong className="font-semibold text-white">{money(whatIf.now)}</strong>{" "}
        today
        {whatIf.btcNow !== null ? (
          <>
            {" "}
            (Bitcoin:{" "}
            <strong className="font-semibold text-white">
              {money(whatIf.btcNow)}
            </strong>
            {whatIf.btcChangePct !== null ? (
              <span className="text-zinc-500"> {pct(whatIf.btcChangePct)}</span>
            ) : null}
            )
          </>
        ) : null}
      </p>
      <p className="mt-2 text-xs text-zinc-500">
        {whatIf.points} daily prices, 365 days ending today. Past performance is
        not a forecast.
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
      <section className="mt-8 w-full rounded-2xl border border-zinc-800 bg-zinc-950/70 p-5 text-left">
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <span className="rounded-full bg-violet-500/15 px-2 py-0.5 font-medium text-violet-300">
            {card.usTicker}
          </span>
          <span>{card.xStockSymbol} on Solana</span>
        </div>

        <h2 className="mt-3 text-xl font-semibold tracking-tight text-white">
          {brand} → {card.company}
        </h2>
        <p className="mt-1 text-sm text-zinc-400">
          Identified as {product || "a product"} ·{" "}
          {Math.round(confidence * 100)}% confidence
          {reason ? ` · ${reason}` : ""}
        </p>

        <div className="mt-4 border-t border-zinc-800 pt-4">
          <PriceRow card={card} />
        </div>

        <WhatIf card={card} />

        <BuyButton card={card} />

        <p className="mt-3 text-xs text-zinc-500">Data by Coingecko API</p>
      </section>
    );
  }

  // Not tokenized: say so plainly, then offer the closest listed peer.
  return (
    <section className="mt-8 w-full rounded-2xl border border-amber-900/50 bg-amber-950/20 p-5 text-left">
      <h2 className="text-lg font-semibold tracking-tight text-white">
        {brand === "unknown" ? "No product recognised" : `${brand} isn’t listed.`}
      </h2>
      <p className="mt-1 text-sm text-zinc-400">
        {brand === "unknown"
          ? "Try again with the product filling more of the frame, in good light."
          : `${brand} is not tokenized, so there is no stock to buy. Nothing is hidden here — no token, no price.`}
      </p>

      {closest ? (
        <div className="mt-4 rounded-xl bg-zinc-900/60 p-3.5">
          <p className="text-sm text-zinc-300">
            Closest listed company:{" "}
            <strong className="font-semibold text-white">
              {closest.company}
            </strong>{" "}
            ({closest.usTicker})
          </p>
          {closest.card ? (
            <div className="mt-3">
              <PriceRow card={closest.card} />
            </div>
          ) : (
            <p className="mt-2 text-xs text-zinc-500">
              Live price unavailable right now.
            </p>
          )}
          {onPickClosest ? (
            <button
              type="button"
              onClick={() => onPickClosest(closest)}
              className="mt-3 w-full rounded-xl bg-violet-600 px-4 py-3 text-sm font-semibold text-white transition active:scale-[0.99]"
            >
              Show {closest.brand} instead
            </button>
          ) : null}
          <p className="mt-2 text-xs text-zinc-500">Data by Coingecko API</p>
        </div>
      ) : (
        <p className="mt-4 text-sm text-zinc-400">
          No same-category company is in the listed set either.
        </p>
      )}
    </section>
  );
}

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
 * In the taste: a white card with a tab across the top that takes the colour of
 * what it holds — fal's switcher rule. The card is the only paper on the bronze
 * screen, which is what makes the data feel like it landed on the photo.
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

/** The tab that caps a card, in the taste's switcher style. */
function CardTab({ ticker, colour }: { ticker: string; colour: string }) {
  return (
    <div
      className="flex items-center gap-2 rounded-t-[2px] px-3 py-2.5 text-[12px] font-medium text-ink"
      style={{ background: colour }}
    >
      <span aria-hidden className="h-2 w-2 rounded-full bg-ink" />
      {ticker}
    </div>
  );
}

/** Live price block, shared by the main card and the fallback peer. */
function PriceRow({ card }: { card: Card }) {
  const up = (card.whatIf.changePct ?? 0) >= 0;
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="min-w-0">
        <div className="text-[44px] font-medium leading-none tracking-[-0.03em] text-ink">
          {money(card.price.inr)}
        </div>
        <div className="hud mt-2 text-muted">
          {card.price.usd !== null ? `$${card.price.usd.toFixed(2)} · ` : ""}1{" "}
          {card.xStockSymbol}
          {card.price.asOf ? ` · ${ago(card.price.asOf)}` : ""}
        </div>
      </div>
      {card.whatIf.changePct !== null ? (
        <span
          className="hud shrink-0 rounded-[2px] px-2 py-1.5 font-medium"
          style={{
            background: up ? "var(--up-bg)" : "var(--down-bg)",
            color: up ? "var(--up-ink)" : "var(--down-ink)",
          }}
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
 *
 * In the taste this is the one serif line on the screen — fal's Focal Text is
 * the prose face, and it is what makes the sentence read as written for a person.
 */
function WhatIf({ card }: { card: Card }) {
  const { whatIf } = card;
  if (whatIf.now === null) {
    return (
      <p className="prose-serif mt-5 text-[16px] leading-relaxed text-ink">
        A year of price history is not available for {card.brand}, so the
        &ldquo;what if&rdquo; comparison cannot be shown honestly.
      </p>
    );
  }

  return (
    <div className="mt-5">
      <div className="tape-ink h-px w-full" aria-hidden />
      <p className="prose-serif mt-4 text-[17px] leading-[1.5] text-ink">
        Your {money(whatIf.amountInr)}, put into {card.brand} stock a year ago,
        would be{" "}
        <strong className="font-semibold">{money(whatIf.now)}</strong> today
        {whatIf.btcNow !== null ? (
          <>
            {" "}
            (Bitcoin:{" "}
            <strong className="font-semibold">{money(whatIf.btcNow)}</strong>
            {whatIf.btcChangePct !== null ? (
              <span className="text-muted"> {pct(whatIf.btcChangePct)}</span>
            ) : null}
            )
          </>
        ) : null}
      </p>
      <p className="hud mt-3 text-muted">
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
      <section className="w-full text-left">
        <CardTab ticker={card.usTicker} colour="var(--signal)" />
        <div className="bg-paper p-5 shadow-[0_18px_40px_-24px_rgba(0,0,0,.9)]">
          <h2 className="text-[27px] font-medium leading-[1.05] tracking-[-0.02em] text-ink">
            {brand} → {card.company}
          </h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
            Identified as {product || "a product"} ·{" "}
            {Math.round(confidence * 100)}% confidence
            {reason ? ` · ${reason}` : ""}
          </p>

          <div className="mt-5">
            <PriceRow card={card} />
          </div>

          <WhatIf card={card} />

          <BuyButton card={card} />

          <div className="tape-ink mt-5 h-px w-full" aria-hidden />
          <p className="hud mt-3 text-muted">Data by Coingecko API</p>
        </div>
      </section>
    );
  }

  // Not tokenized: say so plainly, then offer the closest listed peer.
  return (
    <section className="w-full text-left">
      <CardTab ticker="Not listed" colour="var(--lilac)" />
      <div className="bg-paper p-5 shadow-[0_18px_40px_-24px_rgba(0,0,0,.9)]">
        <h2 className="text-[23px] font-medium leading-[1.1] tracking-[-0.02em] text-ink">
          {brand === "unknown"
            ? "No product recognised"
            : `${brand} isn’t listed.`}
        </h2>
        <p className="prose-serif mt-2.5 text-[16px] leading-relaxed text-ink">
          {brand === "unknown"
            ? "Try again with the product filling more of the frame, in good light."
            : `${brand} is not tokenized, so there is no stock to buy. Nothing is hidden here — no token, no price.`}
        </p>

        {closest ? (
          <>
            <div className="tape-ink mt-5 h-px w-full" aria-hidden />
            <p className="mt-4 text-[15px] leading-relaxed text-ink">
              Closest listed company:{" "}
              <strong className="font-semibold">{closest.company}</strong> (
              {closest.usTicker})
            </p>
            {closest.card ? (
              <div className="mt-4 border border-dashed border-black/25 p-4">
                <PriceRow card={closest.card} />
              </div>
            ) : (
              <p className="hud mt-3 text-muted">
                Live price unavailable right now
              </p>
            )}
            {onPickClosest ? (
              <button
                type="button"
                onClick={() => onPickClosest(closest)}
                className="action on-paper mt-5 w-full px-4 py-3.5 text-[15px] font-medium"
              >
                Show {closest.brand} instead
              </button>
            ) : null}
            <p className="hud mt-4 text-muted">Data by Coingecko API</p>
          </>
        ) : (
          <p className="prose-serif mt-4 text-[16px] leading-relaxed text-ink">
            No same-category company is in the listed set either.
          </p>
        )}
      </div>
    </section>
  );
}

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
 * In the taste: no card, no border, no shadow. The result is a header row (a
 * gradient mark and the company), a large price, the "what if" as body copy,
 * and one filled pill. It reads like a profile, not a receipt.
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

/** The header: a gradient mark with the initial, then who this is. */
function Identity({ brand, company, ticker }: { brand: string; company: string; ticker: string }) {
  return (
    <div className="flex items-center gap-3.5">
      <span
        aria-hidden
        className="brand-gradient grid h-11 w-11 shrink-0 place-items-center rounded-[22px] text-[17px] font-semibold leading-none text-white"
      >
        {brand.charAt(0).toUpperCase()}
      </span>
      <span className="min-w-0">
        <b className="block text-[17px] font-semibold leading-tight text-ink">
          {brand}
        </b>
        <span className="block truncate text-[13px] text-soft" title={`${company} · ${ticker}`}>
          {company} · {ticker} on Solana
        </span>
      </span>
    </div>
  );
}

/** Live price block, shared by the main card and the fallback peer. */
function PriceRow({ card }: { card: Card }) {
  const up = (card.whatIf.changePct ?? 0) >= 0;
  return (
    <>
      <div className="mt-6 text-[44px] font-normal leading-none tracking-[-0.02em] text-ink">
        {money(card.price.inr)}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-soft">
        <span>
          {card.price.usd !== null ? `$${card.price.usd.toFixed(2)} · ` : ""}1{" "}
          {card.xStockSymbol}
          {card.price.asOf ? ` · ${ago(card.price.asOf)}` : ""}
        </span>
        {card.whatIf.changePct !== null ? (
          <span
            className="font-medium"
            style={{ color: up ? "var(--up)" : "var(--down)" }}
          >
            {pct(card.whatIf.changePct)} 1y
          </span>
        ) : null}
      </div>
    </>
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
      <p className="mt-6 text-[17px] leading-[1.45] text-ink2">
        A year of price history is not available for {card.brand}, so the
        &ldquo;what if&rdquo; comparison cannot be shown honestly.
      </p>
    );
  }

  return (
    <div className="mt-6">
      <p className="text-[17px] leading-[1.45] text-ink2">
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
              <span className="text-soft"> {pct(whatIf.btcChangePct)}</span>
            ) : null}
            )
          </>
        ) : null}
      </p>
      <p className="mt-3 text-[13px] text-soft">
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
      <section className="w-full">
        <Identity
          brand={brand}
          company={card.company}
          ticker={card.usTicker}
        />

        <p className="mt-4 text-[13px] leading-relaxed text-soft">
          Identified as {product || "a product"} ·{" "}
          {Math.round(confidence * 100)}% confidence
          {reason ? ` · ${reason}` : ""}
        </p>

        <PriceRow card={card} />
        <WhatIf card={card} />
        <BuyButton card={card} />

        <p className="hud mt-6 border-t border-line pt-4 text-soft2">
          Data by Coingecko API
        </p>
      </section>
    );
  }

  // Not tokenized: say so plainly, then offer the closest listed peer.
  return (
    <section className="w-full">
      <Identity
        brand={brand === "unknown" ? "Unknown" : brand}
        company={
          brand === "unknown" ? "No product recognised" : "Not tokenized"
        }
        ticker="—"
      />

      <p className="mt-6 text-[17px] leading-[1.45] text-ink2">
        {brand === "unknown"
          ? "Try again with the product filling more of the frame, in good light."
          : `${brand} is not tokenized, so there is no stock to buy. Nothing is hidden here — no token, no price.`}
      </p>

      {closest ? (
        <div className="raised mt-6 p-5">
          <p className="text-[15px] leading-relaxed text-ink2">
            Closest listed company:{" "}
            <strong className="font-semibold text-ink">{closest.company}</strong>{" "}
            ({closest.usTicker})
          </p>
          {closest.card ? (
            <div className="mt-4">
              <PriceRow card={closest.card} />
            </div>
          ) : (
            <p className="mt-2 text-[13px] text-soft">
              Live price unavailable right now.
            </p>
          )}
          {onPickClosest ? (
            <button
              type="button"
              onClick={() => onPickClosest(closest)}
              className="action-soft mt-5 w-full px-4 py-3.5 text-[15px]"
            >
              Show {closest.brand} instead
            </button>
          ) : null}
        </div>
      ) : (
        <p className="mt-4 text-[15px] leading-relaxed text-soft">
          No same-category company is in the listed set either.
        </p>
      )}

      <p className="hud mt-6 border-t border-line pt-4 text-soft2">
        Data by Coingecko API
      </p>
    </section>
  );
}

"use client";

import type { Card, Closest } from "@/lib/result";
import BuyButton from "./buy-button";

/**
 * The result: one number, and one thing to do about it.
 *
 * The strip-down, in order of what was removed:
 *   - the identity block (mark + company + "AAPLX on Solana") -> one grey line
 *   - the confidence sentence -> one grey line, shortened
 *   - the bordered/raised panels around the peer and the sent state -> hairlines
 *   - the 1y change, once a pill -> part of the meta line it belongs to
 *   - the "what if" paragraphs -> two sentences, one of them grey
 *
 * What is left is a hierarchy with exactly one peak: the price. It is set at 64px
 * against 12-15px for everything else, which is a 4x+ step — that scale gap IS
 * the design. On this black ground the iridescent gradient is legible as text
 * (the canvas measures its stops at 7.35-13.88:1), so the number wears it and
 * becomes the living thing on the screen. Nothing else does.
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
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  return hrs < 24 ? `${hrs}h ago` : `${Math.round(hrs / 24)}d ago`;
}

/**
 * The price. The screen's one focal object.
 *
 * 64px against 12-15px for the rest of the card. The gradient is the accent, and
 * the shimmer hairline under it is the second and last motion on the screen.
 */
function Price({ card }: { card: Card }) {
  const up = (card.whatIf.changePct ?? 0) >= 0;
  return (
    <div>
      <div
        className="iris text-[clamp(44px,14vw,64px)] font-medium leading-[0.95] tracking-[-0.03em]"
        style={{
          backgroundImage:
            "linear-gradient(100deg, var(--ir-1), var(--ir-2) 38%, var(--ir-3) 68%, var(--ir-4))",
          WebkitBackgroundClip: "text",
          backgroundClip: "text",
          color: "transparent",
        }}
      >
        {money(card.price.inr)}
      </div>
      <div className="shimmer mt-3" aria-hidden />
      <p className="caption mt-3">
        {card.price.usd !== null ? `$${card.price.usd.toFixed(2)} · ` : ""}1{" "}
        {card.xStockSymbol}
        {card.price.asOf ? ` · ${ago(card.price.asOf)}` : ""}
        {card.whatIf.changePct !== null ? (
          <span style={{ color: up ? "var(--up)" : "var(--down)" }}>
            {" "}
            · {pct(card.whatIf.changePct)} 1y
          </span>
        ) : null}
      </p>
    </div>
  );
}

export function ResultCard({
  brand,
  product,
  confidence,
  card,
  closest,
  onPickClosest,
}: {
  brand: string;
  product: string;
  confidence: number;
  card: Card | null;
  closest: Closest | null;
  onPickClosest?: (c: Closest) => void;
}) {
  if (card) {
    const { whatIf } = card;
    return (
      <section className="w-full">
        {/* Who this is, in one line. It identifies; it does not compete. */}
        <h2 className="text-[20px] font-medium leading-tight tracking-[-0.01em] text-ink">
          {brand}
        </h2>
        <p className="caption mt-1">
          {card.company} · {card.usTicker} · identified as{" "}
          {product || "a product"} ({Math.round(confidence * 100)}%)
        </p>

        {/* The one focal thing. */}
        <div className="mt-5 lg:mt-10">
          <Price card={card} />
        </div>

        <BuyButton card={card} />

        {/*
          The "what if". The brief's section 5 wording, which deliberately omits
          the product noun — the vision model returns literal descriptions that
          read as broken grammar when dropped into this sentence.
        */}
        <p className="mt-6 text-[15px] leading-[1.5] text-ink2 lg:mt-10">
          {whatIf.now === null ? (
            <>
              A year of price history is not available for {card.brand}, so the
              &ldquo;what if&rdquo; cannot be shown honestly.
            </>
          ) : (
            <>
              Your {money(whatIf.amountInr)}, put into {card.brand} stock a year
              ago, would be{" "}
              <strong className="font-semibold text-ink">
                {money(whatIf.now)}
              </strong>{" "}
              today
              {whatIf.btcNow !== null ? (
                <>
                  {" "}
                  (Bitcoin: {money(whatIf.btcNow)}
                  {whatIf.btcChangePct !== null
                    ? ` ${pct(whatIf.btcChangePct)}`
                    : ""}
                  )
                </>
              ) : null}
            </>
          )}
        </p>
        {whatIf.now !== null ? (
          <p className="caption mt-3">
            {whatIf.points} daily prices · 365 days · past performance is not a
            forecast
          </p>
        ) : null}



      </section>
    );
  }

  // Not tokenized: the honest answer, and one peer to go to instead.
  const unknown = brand === "unknown";
  return (
    <section className="w-full">
      <h2 className="text-[20px] font-medium leading-tight tracking-[-0.01em] text-ink">
        {unknown ? "No product recognised" : `${brand} isn’t listed`}
      </h2>
      <p className="mt-6 text-[15px] leading-[1.5] text-ink2">
        {unknown
          ? "Try again with the product filling more of the frame, in good light."
          : "Not tokenized, so there is no stock to buy. Nothing is hidden here — no token, no price."}
      </p>

      {closest ? (
        <>
          <div className="mt-10 border-t border-line pt-6">
            <p className="caption">Closest listed company</p>
            <h3 className="mt-2 text-[20px] font-medium leading-tight tracking-[-0.01em] text-ink">
              {closest.company}
            </h3>
            {closest.card ? (
              <div className="mt-6">
                <Price card={closest.card} />
              </div>
            ) : (
              <p className="caption mt-3">Live price unavailable right now</p>
            )}
          </div>
          {onPickClosest ? (
            <button
              type="button"
              onClick={() => onPickClosest(closest)}
              className="action-ghost mt-8 w-full px-5 py-4 text-[15px]"
            >
              Show {closest.brand} instead
            </button>
          ) : null}
        </>
      ) : (
        <p className="caption mt-6">
          No same-category company is in the listed set either.
        </p>
      )}

    </section>
  );
}

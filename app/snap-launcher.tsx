"use client";

import { useRef, useState } from "react";
import { ResultCard } from "./result-card";
import type { ApiError, Closest, IdentifyResponse } from "@/lib/result";

/**
 * The camera launcher and snap flow.
 *
 * Uses a plain file input with `capture="environment"` so a phone opens the rear
 * camera directly, per the brief's scope. The chosen photo is POSTed to
 * /api/identify; the server downscales it, identifies the brand and returns the
 * card with live CoinGecko data. The photo is never stored.
 *
 * In the taste: the photo is a cut-out, framed by a 1px dashed rule (`.tape`),
 * on the cyan chip type. The capture control is the one neon element on the
 * screen — fal's rule that the primary action and nothing else takes the neon.
 */

type Phase = "idle" | "working" | "done" | "error";

export default function SnapLauncher() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [alt, setAlt] = useState<string>("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [result, setResult] = useState<IdentifyResponse | null>(null);
  const [error, setError] = useState<string>("");

  async function identify(file: File) {
    setPhase("working");
    setError("");
    setResult(null);

    const body = new FormData();
    body.append("photo", file);

    try {
      const res = await fetch("/api/identify", { method: "POST", body });
      const data = (await res.json()) as IdentifyResponse | ApiError;
      if (!res.ok || !data.ok) {
        setError(
          "error" in data && data.error
            ? data.error
            : "That photo could not be identified."
        );
        setPhase("error");
        return;
      }
      setResult(data);
      setPhase("done");
    } catch {
      setError("Could not reach the server. Check your connection and retry.");
      setPhase("error");
    }
  }

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Allow re-picking the same file after an error.
    e.target.value = "";
    if (!file) return;

    setAlt(file.name);
    setPreview((old) => {
      if (old) URL.revokeObjectURL(old);
      return URL.createObjectURL(file);
    });
    void identify(file);
  }

  /** Show the suggested peer as the main card, without another snap. */
  function pickClosest(closest: Closest) {
    if (!result || !closest.card) return;
    setResult({
      ...result,
      brand: closest.brand,
      card: closest.card,
      closest: null,
      reason: `Chosen as the closest listed ${closest.company} alternative.`,
    });
  }

  const working = phase === "working";
  const captured = Boolean(preview && phase !== "idle");

  return (
    <div className="mt-9 flex w-full flex-1 flex-col">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={onPick}
        className="hidden"
        aria-label="Take or choose a photo of a product"
      />

      {/*
        The stage. Stacked on a phone; on web the photo and the results sit side
        by side. Both states keep one reserved height so nothing above the card
        moves when a snap arrives.
      */}
      <div className="flex flex-1 flex-col gap-7 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start lg:gap-10">
        <div className="flex min-w-0 flex-col">
          {captured ? (
            <figure className="flex h-[17rem] flex-col justify-center md:h-[22rem] lg:h-auto lg:justify-start">
              <figcaption className="mb-4 flex items-center justify-between gap-3 text-[13px] text-soft">
                <span className="truncate">{alt}</span>
                {working ? (
                  <span className="shrink-0 font-medium text-pill">Reading…</span>
                ) : null}
              </figcaption>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={preview!}
                alt={`Selected product photo: ${alt}`}
                className="mx-auto max-h-56 w-auto max-w-full rounded-[var(--radius)] object-contain md:max-h-[15rem] lg:max-h-[19rem]"
              />
            </figure>
          ) : (
            <div className="raised flex h-[17rem] flex-col items-center justify-center gap-6 px-6 py-10 md:h-[22rem] lg:h-[20rem]">
              <p className="text-center text-[15px] text-soft">
                {working ? "Reading the label…" : "Point at something you own"}
              </p>

              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={working}
                className="action w-full max-w-sm px-6 py-5 text-[17px] disabled:opacity-50"
              >
                {working ? "Reading the label…" : "Snap something you own"}
              </button>
            </div>
          )}

          {working ? (
            <p className="sr-only" role="status">
              Identifying the maker and fetching the live price…
            </p>
          ) : null}

          {phase === "error" ? (
            <div className="raised mt-6 p-5">
              <h2 className="text-[15px] font-semibold text-ink">
                That didn’t work
              </h2>
              <p className="mt-1.5 text-[15px] leading-relaxed text-soft">
                {error}
              </p>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="action-soft mt-4 w-full px-4 py-3.5 text-[15px]"
              >
                Try another photo
              </button>
            </div>
          ) : null}
        </div>

        {/* Where the results live: under the photo on a phone, beside it on web. */}
        <div className="flex min-w-0 flex-col">
          {phase === "done" && result ? (
            <>
              <div className={captured ? "-mt-4 lg:mt-0" : "mt-6 lg:mt-0"}>
                <ResultCard
                  brand={result.brand}
                  product={result.product}
                  confidence={result.confidence}
                  reason={result.reason}
                  card={result.card}
                  closest={result.closest}
                  onPickClosest={pickClosest}
                />
              </div>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="action-quiet mt-6 w-fit text-[15px]"
              >
                Snap something else
              </button>
            </>
          ) : (
            <div className="hidden lg:block">
              <p className="text-[15px] text-soft">Waiting for a snap</p>
              <p className="mt-2 max-w-[38ch] text-[15px] leading-relaxed text-soft">
                The result lands here — live price, the one-year line, and the
                buy.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

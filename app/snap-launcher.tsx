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
        Both states get the same reserved height. The empty viewfinder and the
        photo frame are the same box, so when a snap swaps one for the other
        nothing above the card moves — and the card can be pulled up over the
        photo without the whole column shifting under the user's eye.
      */}
      {captured ? (
        /*
          The cut-out: dashed frame, caption above it. The caption sits above
          rather than below because the result card is pulled up over the
          photo's lower edge.
        */
        <figure className="grid h-[17rem] content-center border border-dashed border-white/55 p-3">
          <figcaption className="hud mb-3 flex items-center justify-between gap-3 text-signal">
            <span className="truncate">{alt}</span>
            {working ? <span className="shrink-0 text-action">Reading…</span> : null}
          </figcaption>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={preview!}
            alt={`Selected product photo: ${alt}`}
            className="mx-auto max-h-56 w-auto max-w-full"
          />
        </figure>
      ) : (
        <div className="flex h-[17rem] flex-col items-center justify-center gap-6 border border-dashed border-white/40 px-5 py-10">
          <p className="hud text-center text-signalsof">
            {working ? "Reading the label…" : "Point at something you own"}
          </p>

          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={working}
            className="action w-full px-6 py-5 text-[17px] font-medium tracking-[-0.01em] disabled:opacity-50"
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
        <div className="mt-6 border border-dashed border-white/55 p-5">
          <h2 className="hud text-action">That didn’t work</h2>
          <p className="prose-serif mt-2 text-[15px] leading-relaxed text-signal">
            {error}
          </p>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="mt-4 w-full rounded-[2px] bg-paper px-4 py-3 text-[14px] font-medium text-ink transition-colors duration-100 hover:bg-[#e4e4e4]"
          >
            Try another photo
          </button>
        </div>
      ) : null}

      {phase === "done" && result ? (
        <>
          {/*
            The card is pulled up over the photo's lower edge, so it lands on
            the product rather than beside it.
          */}
          <div className={captured ? "-mt-5" : "mt-6"}>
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
            className="hud mx-auto mt-5 block text-action underline underline-offset-4"
          >
            Snap something else
          </button>
        </>
      ) : null}
    </div>
  );
}

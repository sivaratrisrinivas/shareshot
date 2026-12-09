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

  // The two columns only exist once there is something to put in the second
  // one. Before a result the screen is a single centred column, so the page is
  // never half-reserved for content that has not arrived.
  const hasResult = phase === "done" && result !== null;

  return (
    <div className="flex w-full flex-col">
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
        On web the answer needs a column beside the object rather than under it,
        so the screen keeps its promise at both widths: one object on the left,
        the answer on the right.
      */}
      <div
        className={
          hasResult
            ? "flex flex-col items-center gap-4 [@media(max-height:600px)]:gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-center lg:gap-16"
            : "flex flex-col items-center gap-4"
        }
      >
        <div className="flex w-full flex-col items-center">
          {phase === "done" && result ? (
            /*
              After a snap the object becomes the photo. The orb steps back to
              64px so it is unmistakably no longer the focal thing — the photo
              is, and it is the only image on the screen.
            */
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="group flex flex-col items-center gap-5 [@media(max-height:600px)]:gap-4"
              aria-label="Snap something else"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={preview!}
                alt={`The product you snapped: ${alt}`}
                className="max-h-[20vh] w-auto max-w-full rounded-2xl object-contain sm:max-h-[26vh] lg:max-h-[46vh] [@media(max-height:600px)]:max-h-[15vh]"
              />
              <span className="orb orb-resnap">
                <span className="orb-halo" aria-hidden />
                <span className="orb-rim" aria-hidden />
                <span className="orb-core" aria-hidden />
                <span className="orb-face">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/mark.png" alt="" width={24} height={24} />
                </span>
              </span>
              <span className="caption transition-colors group-hover:text-ink2">
                Snap something else
              </span>
            </button>
          ) : (
            <>
              {/*
                The one object. It is the button, the progress state and the
                empty state — one thing doing three jobs, which is why this
                screen needs nothing else on it.
              */}
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={working}
                className="orb"
                aria-label="Snap something you own"
              >
                <span className="orb-halo" aria-hidden />
                <span className="orb-rim" aria-hidden />
                <span className="orb-core" aria-hidden />
                <span className="orb-face">
                  {working ? (
                    <span className="caption text-ink2">Reading…</span>
                  ) : (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src="/mark.png" alt="" width={54} height={54} />
                  )}
                </span>
              </button>

              {/* Five words. The only instruction on the screen. */}
              <p className="mt-8 text-[15px] font-medium text-ink">
                {working ? "Reading the label…" : "Snap something you own"}
              </p>
            </>
          )}

          {working ? (
            <p className="sr-only" role="status">
              Identifying the maker and fetching the live price…
            </p>
          ) : null}

          {phase === "error" ? (
            <div className="mt-9 w-full max-w-sm text-center">
              <p className="text-[15px] leading-relaxed text-ink2">{error}</p>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="action-ghost mt-5 w-full px-5 py-3.5 text-[15px]"
              >
                Try another photo
              </button>
            </div>
          ) : null}
        </div>

        {/* The answer, when there is one. Nothing here until there is. */}
        {phase === "done" && result ? (
          <div className="w-full">
            <ResultCard
              brand={result.brand}
              product={result.product}
              confidence={result.confidence}
              card={result.card}
              closest={result.closest}
              onPickClosest={pickClosest}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}

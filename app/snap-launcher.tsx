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
 * Every state in the demo script is represented: idle, working, listed result,
 * and the not-tokenized fallback.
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

  return (
    <div className="mt-10 flex w-full flex-col items-center">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={onPick}
        className="hidden"
        aria-label="Take or choose a photo of a product"
      />

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={working}
        className="w-full max-w-xs rounded-2xl bg-violet-600 px-6 py-5 text-lg font-semibold text-white shadow-lg shadow-violet-900/40 transition active:scale-[0.98] disabled:opacity-60"
      >
        {working ? "Reading the label…" : "Snap something you own"}
      </button>

      {preview ? (
        <figure className="mt-8 w-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={preview}
            alt={`Selected product photo: ${alt}`}
            className="mx-auto max-h-56 w-auto rounded-xl border border-zinc-800 object-contain"
          />
        </figure>
      ) : null}

      {working ? (
        <p className="mt-4 text-sm text-zinc-400" role="status">
          Identifying the maker and fetching the live price…
        </p>
      ) : null}

      {phase === "error" ? (
        <div className="mt-6 w-full rounded-2xl border border-rose-900/50 bg-rose-950/20 p-5 text-left">
          <h2 className="text-sm font-semibold text-white">
            That didn’t work
          </h2>
          <p className="mt-1 text-sm text-zinc-400">{error}</p>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="mt-3 rounded-xl bg-zinc-800 px-4 py-2.5 text-sm font-semibold text-white"
          >
            Try another photo
          </button>
        </div>
      ) : null}

      {phase === "done" && result ? (
        <>
          {result.card && result.product ? (
            <p className="mt-4 text-xs text-zinc-500">
              Identified {result.product}.
            </p>
          ) : null}
          <ResultCard
            brand={result.brand}
            product={result.product}
            confidence={result.confidence}
            reason={result.reason}
            card={result.card}
            closest={result.closest}
            onPickClosest={pickClosest}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="mt-4 text-sm font-medium text-violet-300 underline underline-offset-4"
          >
            Snap something else
          </button>
        </>
      ) : null}
    </div>
  );
}

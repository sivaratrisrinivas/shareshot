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
 *
 * Visually this is the viewfinder: the shutter control captures, and the photo
 * that comes back is framed in corner brackets with a readout under it. The
 * result card is then pulled up over the photo's lower edge, so it lands on the
 * product the way a price sticker lands on the thing it prices.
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
    <div className="mt-9 w-full">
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
        The frame. Before a snap it is an empty viewfinder holding the shutter;
        after a snap the photo sits inside the same brackets, so the chrome does
        not move when the picture arrives.

        The readout sits ABOVE the photo, not below it: the result card is
        pulled up over the photo's lower edge, and anything underneath would be
        covered by it.
      */}
      <div className="vf relative rounded-sm p-3 pb-4">
        {captured ? (
          <>
            <p className="hud mb-2.5 flex items-center gap-2 text-zinc-400">
              <span className="truncate">{alt}</span>
              {working ? (
                <span className="shrink-0 text-bracket">Reading…</span>
              ) : null}
            </p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={preview!}
              alt={`Selected product photo: ${alt}`}
              className="mx-auto max-h-60 w-auto max-w-full rounded-sm object-contain"
            />
          </>
        ) : (
          <div className="flex min-h-[9.5rem] flex-col items-center justify-center gap-4 py-4">
            <p
              className="hud text-center text-zinc-400"
              role={working ? "status" : undefined}
            >
              {working ? "Reading the label…" : "Point at something you own"}
            </p>

            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={working}
              className="group flex items-center gap-3 rounded-full bg-bracket px-6 py-4 text-base font-semibold text-ink transition active:scale-[0.98] disabled:opacity-60"
            >
              {/* The shutter: an aperture ring inside a ring. */}
              <span
                aria-hidden
                className="grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 border-ink/70"
              >
                <span className="h-2.5 w-2.5 rounded-full bg-ink/80 transition group-active:scale-90" />
              </span>
              Snap something you own
            </button>
          </div>
        )}

        {working ? (
          <p className="sr-only" role="status">
            Identifying the maker and fetching the live price…
          </p>
        ) : null}
      </div>

      {phase === "error" ? (
        <div className="mt-6 w-full rounded-md border border-rose-900/50 bg-rose-950/20 p-5">
          <h2 className="hud text-rose-300">That didn’t work</h2>
          <p className="mt-2 text-sm leading-relaxed text-zinc-300">{error}</p>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="mt-4 w-full rounded-md border border-zinc-700 bg-zinc-900 px-4 py-3 text-sm font-semibold text-white transition active:scale-[0.99]"
          >
            Try another photo
          </button>
        </div>
      ) : null}

      {phase === "done" && result ? (
        <>
          {/*
            The sticker lands on the photo: pulled up over its lower edge, with
            the photo's own frame left visible above it.
          */}
          <div className={captured ? "-mt-6 px-1" : "mt-2"}>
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
            className="hud mx-auto mt-5 block text-bracket underline underline-offset-4"
          >
            Snap something else
          </button>
        </>
      ) : null}
    </div>
  );
}

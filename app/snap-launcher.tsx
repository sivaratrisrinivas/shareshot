"use client";

import { useRef, useState } from "react";

/**
 * The camera launcher. Uses a plain file input with `capture="environment"` so
 * a phone opens the rear camera directly (per the brief's scope).
 *
 * The photo is not sent anywhere yet — the identify step lands in the next
 * build block. Selecting a file shows a preview so the flow is demonstrable.
 */
export default function SnapLauncher() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [name, setName] = useState<string>("");

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setName(file.name);
    setPreview((old) => {
      if (old) URL.revokeObjectURL(old);
      return URL.createObjectURL(file);
    });
  }

  return (
    <div className="mt-10 flex flex-col items-center">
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
        className="w-full max-w-xs rounded-2xl bg-violet-600 px-6 py-5 text-lg font-semibold text-white shadow-lg shadow-violet-900/40 transition active:scale-[0.98]"
      >
        Snap something you own
      </button>

      {preview ? (
        <figure className="mt-8 w-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={preview}
            alt={`Selected product photo: ${name}`}
            className="mx-auto max-h-64 w-auto rounded-xl border border-zinc-800 object-contain"
          />
          <figcaption className="mt-3 text-xs text-zinc-500">
            Photo captured. Identification is not wired up yet.
          </figcaption>
        </figure>
      ) : null}
    </div>
  );
}

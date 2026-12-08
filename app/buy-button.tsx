"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PhantomWalletName } from "@solana/wallet-adapter-phantom";
import { VersionedTransaction, type PublicKey } from "@solana/web3.js";
import type { Card } from "@/lib/result";

/**
 * The "own Rs 50" step.
 *
 * One button, one tap. It connects the wallet and builds the swap together, so
 * the only thing the user has to think about is the signature:
 *
 *   1. tap  -> connect (silent in Phantom's in-app browser; the provider also
 *              autoConnects a returning visitor, so this is often already done)
 *   2. POST /api/swap/build -> an UNSIGNED transaction, built server-side
 *   3. the wallet signs it here, on the phone
 *   4. send it on-chain and show the Solscan link
 *
 * The server never holds a key and cannot move funds on its own; step 3 happens
 * in Phantom. Nothing here fabricates success: the confirmation shown is the
 * real signature, and a failure says so.
 *
 * Demonstrates the brief's core claim — this works while Nasdaq is closed.
 */

type Phase = "idle" | "connecting" | "quoting" | "signing" | "sent" | "error";

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

/**
 * base64 -> bytes WITHOUT `Buffer`.
 *
 * `Buffer` is a Node global: nothing in this app bundles a browser polyfill, so
 * `Buffer.from(...)` here would compile cleanly and then throw
 * "Cannot read properties of undefined" on the first tap in a real browser.
 * `atob` is available in every browser and gives the same bytes.
 */
function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/** Wallet errors are named, not worded; map the ones a user can actually hit. */
function friendly(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  const name = e instanceof Error ? e.name : "";
  if (/user rejected|rejected the request/i.test(msg)) {
    return "You cancelled the request in your wallet.";
  }
  if (name === "WalletNotReadyError") {
    return "No Solana wallet is available in this browser. Open this page inside Phantom's in-app browser.";
  }
  if (name === "WalletNotSelectedError") {
    return "No wallet was selected. Tap again to connect.";
  }
  return msg.slice(0, 160);
}

/** The brief's one-tap amount. */
const AMOUNT_INR = 50;

export default function BuyButton({ card }: { card: Card }) {
  const { connection } = useConnection();
  const { publicKey, connected, connect, disconnect, select, sendTransaction, wallet } =
    useWallet();

  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [txid, setTxid] = useState("");
  const [tokensOut, setTokensOut] = useState<number | null>(null);
  /** A tap that still has a connect step in front of it. */
  const [pending, setPending] = useState(false);
  /** Guards the connect-then-buy effect against buying twice. */
  const startedRef = useRef(false);
  /**
   * Guards the same effect against re-selecting in a loop. A failed connect
   * makes the provider drop the selected wallet (`onConnectError` ->
   * `changeWallet(null)`), which would otherwise send this effect back to the
   * `!wallet` branch and select again, forever.
   */
  const selectedRef = useRef(false);

  const short = publicKey
    ? `${publicKey.toBase58().slice(0, 4)}…${publicKey.toBase58().slice(-4)}`
    : "";

  const buy = useCallback(
    async (payer: PublicKey) => {
      setPhase("quoting");
      setError("");
      setTxid("");

      try {
        // 1. Server builds the unsigned transaction.
        const res = await fetch("/api/swap/build", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            id: card.coingeckoId,
            amountInr: AMOUNT_INR,
            userPublicKey: payer.toBase58(),
          }),
        });
        const data = (await res.json()) as {
          ok: boolean;
          error?: string;
          swapTransaction?: string;
          outAmount?: string;
        };
        if (!res.ok || !data.ok || !data.swapTransaction) {
          setError(data.error ?? "Could not build the swap.");
          setPhase("error");
          return;
        }

        // 2. The wallet signs it on the device.
        setPhase("signing");
        const tx = VersionedTransaction.deserialize(
          base64ToBytes(data.swapTransaction)
        );
        const signature = await sendTransaction(tx, connection, {
          skipPreflight: false,
          maxRetries: 3,
        });

        // 3. Confirm, so the link we show is real.
        const latest = await connection.getLatestBlockhash();
        const conf = await connection.confirmTransaction(
          { signature, ...latest },
          "confirmed"
        );

        setTokensOut(data.outAmount ? Number(data.outAmount) / 10 ** 8 : null);
        setTxid(signature);
        setPhase(conf.value.err ? "error" : "sent");
        if (conf.value.err) setError("The transaction was rejected on-chain.");
      } catch (e) {
        // Phantom throws a plain Error on user rejection; surface it honestly.
        setError(friendly(e));
        setPhase("error");
      }
    },
    [card.coingeckoId, connection, sendTransaction]
  );

  /**
   * The second half of the fused tap.
   *
   * A wallet is not selected on a fresh visit, and `connect()` alone would throw
   * WalletNotSelectedError. Selecting is a state change that resolves the
   * adapter in the provider's own useMemo, so it lands on the *next* render —
   * which is why the connect-then-buy sequence is driven from this effect
   * rather than straight from the click handler.
   */
  useEffect(() => {
    if (!pending) return;

    if (!wallet) {
      if (selectedRef.current) {
        setPending(false);
        setError(
          "Your wallet did not connect. Tap again to retry."
        );
        setPhase("error");
        return;
      }
      selectedRef.current = true;
      select(PhantomWalletName);
      return;
    }
    if (!connected) {
      connect().catch((e) => {
        setPending(false);
        setError(friendly(e));
        setPhase("error");
      });
      return;
    }
    if (publicKey && !startedRef.current) {
      startedRef.current = true;
      setPending(false);
      void buy(publicKey);
    }
  }, [pending, wallet, connected, publicKey, select, connect, buy]);

  /**
   * Warm the swap path while the user is still reading the card.
   *
   * Same route the buy uses, so it primes both caches the buy needs — the
   * CoinGecko USDC/INR rate and the Jupiter quote — and nothing else. It takes
   * no wallet, changes no state, and buys nothing.
   */
  useEffect(() => {
    const ctl = new AbortController();
    void fetch("/api/swap/quote", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: card.coingeckoId, amountInr: AMOUNT_INR }),
      signal: ctl.signal,
    }).catch(() => {});
    return () => ctl.abort();
  }, [card.coingeckoId]);

  /** One tap: connect if needed, then buy. */
  function onTap() {
    if (connected && publicKey) {
      startedRef.current = true;
      void buy(publicKey);
      return;
    }
    startedRef.current = false;
    selectedRef.current = false;
    setError("");
    setPhase("connecting");
    setPending(true);
  }

  // ---- sent ---------------------------------------------------------------
  if (phase === "sent" && txid) {
    const shareUrl = `${typeof window === "undefined" ? "" : window.location.origin}/own/${card.usTicker}`;
    const shareText = `I own a piece of ${card.brand}. Get yours →`;
    return (
      <div className="mt-4 rounded-xl border border-emerald-900/50 bg-emerald-950/20 p-4">
        <p className="text-sm font-semibold text-white">
          You own {tokensOut !== null ? tokensOut.toFixed(6) : "—"}{" "}
          {card.xStockSymbol}
        </p>
        <p className="mt-1 text-xs text-zinc-400">
          Bought for {inr.format(AMOUNT_INR)} from {short}.
        </p>
        <a
          href={`https://solscan.io/tx/${txid}`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-block break-all text-xs font-medium text-violet-300 underline underline-offset-4"
        >
          View on Solscan ↗
        </a>

        {/*
          The Blink share. `shareUrl` is the human URL that actions.json maps to
          the action endpoint, so this unfurls as a buy button on X.
        */}
        <a
          href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(
            shareText
          )}&url=${encodeURIComponent(shareUrl)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 block w-full rounded-xl bg-white px-4 py-3 text-center text-sm font-semibold text-black"
        >
          Share as a Blink on X
        </a>
        <p className="mt-2 break-all text-xs text-zinc-500">{shareUrl}</p>
      </div>
    );
  }

  const busy = pending || phase === "quoting" || phase === "signing";

  return (
    <div className="mt-4">
      <button
        type="button"
        onClick={onTap}
        disabled={busy}
        className="w-full rounded-xl bg-violet-600 px-4 py-4 text-base font-semibold text-white shadow-lg shadow-violet-900/40 transition active:scale-[0.99] disabled:opacity-60"
      >
        {pending
          ? "Connecting your wallet…"
          : phase === "quoting"
            ? "Getting a live quote…"
            : phase === "signing"
              ? "Confirm in your wallet…"
              : `Own ${inr.format(AMOUNT_INR)} of ${card.brand}`}
      </button>

      {connected && publicKey ? (
        <div className="mt-2 flex items-center justify-between text-xs text-zinc-500">
          <span>
            {wallet?.adapter.name ?? "Wallet"} · {short}
          </span>
          <button
            type="button"
            onClick={() => disconnect().catch(() => {})}
            className="underline underline-offset-4"
          >
            Disconnect
          </button>
        </div>
      ) : (
        <p className="mt-2 text-xs text-zinc-500">
          One tap connects your Solana wallet and builds the swap. Buying works
          at any hour, even while Nasdaq is closed.
        </p>
      )}

      {phase === "error" && error ? (
        <p className="mt-3 rounded-lg bg-rose-950/30 p-3 text-xs text-rose-300">
          {error}
        </p>
      ) : null}
    </div>
  );
}

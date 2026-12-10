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

type Phase = "idle" | "connecting" | "quoting" | "signing" | "confirming" | "sent" | "error";

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

/**
 * Lamports a buyer needs beyond the swap itself.
 *
 * The swap creates the xStock token account on first buy, and that account
 * costs ~0.00203928 SOL in rent, which the payer fronts. 0.003 covers the rent
 * plus the base signature fee with room to spare, so a wallet holding exactly
 * this reserve is not told it is short when it is not.
 */
const RESERVE_LAMPORTS = 3_000_000; // 0.003 SOL

/** Lamports in one SOL, for turning a balance into a figure to show. */
const LAMPORTS_PER_SOL = 1_000_000_000;

type Shortfall = {
  /** What the wallet has, in SOL. */
  haveSol: number;
  /** What this buy needs in total, in SOL. */
  needSol: number;
  /** Rupees to add, using the live SOL/INR rate. */
  needInr: number;
};

/**
 * Whether a wallet balance covers a buy.
 *
 * Deliberately conservative in one direction only: it must never claim a
 * wallet is short when it is not, because that blocks a buy that would have
 * worked. A wallet that has enough is allowed through even if the estimate is
 * rough, so every number here is rounded up to the side of "probably fine".
 *
 * Returns null when the buy should proceed, or the figures to show when it
 * should not.
 */
function shortfall(
  balanceLamports: number,
  swapBaseUnits: number,
  inrPerToken: number | null
): Shortfall | null {
  const costLamports =
    swapBaseUnits > 0 ? swapBaseUnits + RESERVE_LAMPORTS : RESERVE_LAMPORTS;
  if (balanceLamports >= costLamports) return null;
  const needSol = (costLamports - balanceLamports) / LAMPORTS_PER_SOL;
  // A rate we do not have is not a reason to invent one; the rupees line is
  // dropped rather than guessed.
  const needInr =
    typeof inrPerToken === "number" && inrPerToken > 0 ? needSol * inrPerToken : 0;
  return {
    haveSol: balanceLamports / LAMPORTS_PER_SOL,
    needSol,
    needInr,
  };
}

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

/**
 * Wallet and RPC errors are named, not worded; map the ones a user can hit.
 *
 * `broadcast` records whether a signature had already come back from
 * `sendTransaction` before the failure. That single fact decides what may
 * honestly be claimed. Before broadcast, nothing reached the network, so
 * "nothing was bought" is a fact. After it, the transaction is out there and
 * may still land, so the only true statement is that we could not confirm it.
 * The brief forbids showing data we have not observed, and a settled outcome we
 * never saw is exactly that.
 *
 * The fallback deliberately does NOT pass the raw message through. Solana
 * errors are frequently a truncated base58 signature or a blob of raw JSON, and
 * showing that to someone who just tapped Buy reads as a crash rather than as
 * an explanation. The name is kept (it is short and greppable); the body is
 * not, unless it is already a readable sentence.
 */
function friendly(e: unknown, broadcast: boolean): string {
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
  /*
   * Both expiry errors mean "we stopped waiting", not "the network refused it".
   * web3.js throws them from a Promise.race when the timeout elapses or the
   * block height passes the expiry, and by then the transaction has been sent.
   * So the honest copy is check-then-retry, never a claim about the outcome.
   */
  if (
    name === "TransactionExpiredBlockheightExceededError" ||
    name === "TransactionExpiredTimeoutError" ||
    broadcast
  ) {
    return "This was sent but the network has not confirmed it yet, so it may still go through. Check the transaction before retrying, so you do not buy twice.";
  }
  // A JSON-RPC failure is the endpoint misbehaving, not the user's wallet.
  if (/403|forbidden|access forbidden|429|rate limit/i.test(msg)) {
    return "The Solana endpoint refused this request. Nothing was bought. Try again in a moment.";
  }
  if (/failed to fetch|networkerror|network request failed/i.test(msg)) {
    return "Could not reach the Solana network. Check your connection and tap again.";
  }

  // Keep only the name, or a message that already reads as prose. A bare
  // base58 signature has no spaces and runs long; a sentence does not.
  const looksLikeProse = msg.length <= 140 && /\s/.test(msg) && !/^[1-9A-HJ-NP-Za-km-z]{60,}/.test(msg);
  if (name && looksLikeProse) return `${name}: ${msg}`;
  if (looksLikeProse) return msg;
  if (name) return `The swap failed (${name}). Nothing was bought.`;
  return "The swap failed. Nothing was bought. Tap again to retry.";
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
  /**
   * A signature we handed to the network but could not confirm.
   *
   * Kept separate from `txid` because the two mean opposite things: `txid` is a
   * transaction we watched confirm, this is one that may still be in flight.
   * Both need the signature, because without it the user has no way to check
   * the chain themselves and no one can tell retrying from double-buying.
   */
  const [unconfirmed, setUnconfirmed] = useState("");
  /**
   * Whether `unconfirmed` is still in flight or the chain has settled it.
   *
   * The link is worth showing either way, but the label must not promise an
   * unknown outcome. "Check" invites a look; "View" states there is something
   * decided to see.
   */
  const [unconfirmedSettled, setUnconfirmedSettled] = useState(false);
  /**
   * Set when the wallet cannot cover the buy, so the card can offer the address
   * to top up instead of opening a wallet dialog that was going to fail.
   *
   * Holding the figures rather than a boolean lets the message name what is
   * missing, and `null` means "not checked or fine", so the gate only ever
   * appears on a real shortfall.
   */
  const [needFunds, setNeedFunds] = useState<Shortfall | null>(null);
  /** The card's own copy of the address, for the copy button. */
  const [copied, setCopied] = useState(false);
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
      setUnconfirmed("");
      setUnconfirmedSettled(false);
      setCopied(false);

      /*
       * Whether a signature has come back from the wallet yet. Set as soon as
       * `sendTransaction` resolves, because that is the moment the transaction
       * becomes something the network might act on. Every failure after it has
       * to be reported as "unconfirmed", not "failed".
       */
      let signature: string | null = null;
      let broadcast = false;

      try {
        /*
         * 0. Pre-flight: can this wallet pay for the buy at all?
         *
         * Checked before the build so a wallet that cannot cover the swap is
         * told what to add instead of being walked through a wallet dialog that
         * was always going to fail. The quote is what makes the amount exact:
         * it returns the base units the swap will spend and the live rate, so
         * the figure shown is the real one rather than a guess.
         *
         * `input` is deliberately omitted. The server owns the default, and the
         * quote response reports which token it sized, so the check measures the
         * same token the transaction will spend instead of a second guess that
         * could drift from it.
         *
         * A failure to reach the quote is not treated as a shortfall. If the
         * check cannot run, the buy proceeds and fails honestly further down,
         * because blocking a working buy on a failed check is the worse error.
         */
        let spend: { input?: string; baseUnits: number; inrPerToken: number | null } | null = null;
        try {
          const qRes = await fetch("/api/swap/quote", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ id: card.coingeckoId, amountInr: AMOUNT_INR }),
          });
          if (qRes.ok) {
            const q = (await qRes.json()) as {
              ok?: boolean;
              quote?: {
                input?: string;
                amountBaseUnits?: number;
                inputInr?: number;
              };
            };
            if (q.ok && q.quote) {
              spend = {
                input: q.quote.input,
                baseUnits: q.quote.amountBaseUnits ?? 0,
                // The quote reports the input token's own INR rate, so the
                // rupees-to-add line is right whichever token it is.
                inrPerToken: q.quote.inputInr ?? null,
              };
            }
          }
        } catch {
          /* A check that cannot run must not block the buy. */
        }

        /*
         * Only a SOL buy can be gated on the SOL balance. A USDC buy spends
         * USDC and pays its fee in SOL, so a SOL figure alone does not say
         * whether it can proceed and a wrong guess would block it.
         */
        if (spend && spend.input === "SOL") {
          const lamports = await connection.getBalance(payer, "confirmed");
          const short = shortfall(lamports, spend.baseUnits, spend.inrPerToken);
          if (short) {
            setNeedFunds(short);
            setPhase("idle");
            setPending(false);
            return;
          }
        }
        setNeedFunds(null);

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
          lastValidBlockHeight?: number | null;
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
        signature = await sendTransaction(tx, connection, {
          skipPreflight: false,
          maxRetries: 3,
        });
        // From here the transaction exists on the network. Anything that goes
        // wrong now is an unconfirmed send, not a failed one.
        broadcast = true;

        // 3. Confirm, so the link we show is real.
        //
        // Confirm against the transaction's OWN blockhash, never a freshly
        // fetched one. `confirmTransaction` uses the expiry height to decide
        // when to stop waiting: it polls `getBlockHeight` and gives up once
        // that passes the height it was handed. A fresh `getLatestBlockhash()`
        // returns a *different* blockhash whose expiry belongs to a different
        // block, so the window it measures has nothing to do with the signed
        // transaction. Jupiter already told us the right height when it built
        // the transaction, so use that.
        //
        // The fallback is for a build response with no height (Jupiter omits it
        // on some routes). `tx.message.recentBlockhash` is still the hash the
        // transaction was actually signed against, so pairing it with a
        // re-fetched height is the closest honest answer available.
        setPhase("confirming");
        const expiry =
          typeof data.lastValidBlockHeight === "number"
            ? {
                blockhash: tx.message.recentBlockhash,
                lastValidBlockHeight: data.lastValidBlockHeight,
              }
            : await connection.getLatestBlockhash();

        const conf = await connection.confirmTransaction(
          { signature, ...expiry },
          "confirmed"
        );

        setTokensOut(data.outAmount ? Number(data.outAmount) / 10 ** 8 : null);
        setTxid(signature);
        setPhase(conf.value.err ? "error" : "sent");
        if (conf.value.err) {
          // The chain said no. That is a settled outcome, so a plain statement
          // is honest, and Solscan still shows the attempt for anyone curious.
          setUnconfirmed(signature);
          setUnconfirmedSettled(true);
          setError("The transaction was rejected on-chain.");
        }
      } catch (e) {
        // Phantom throws a plain Error on user rejection; surface it honestly.
        setError(friendly(e, broadcast));
        // Keep the signature whenever we had one. On a timeout this is the only
        // way the user can tell whether they bought or should retry.
        if (broadcast && signature) {
          setUnconfirmed(signature);
          setUnconfirmedSettled(false);
        }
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
        // A connect failure is before any signing, so nothing is in flight.
        setError(friendly(e, false));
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
      <div className="mt-8 border-t border-line pt-6">
        <p className="caption">You now own</p>
        <p className="mt-2 text-[34px] font-medium leading-none tracking-[-0.02em] text-ink">
          {tokensOut !== null ? tokensOut.toFixed(6) : "—"}{" "}
          <span className="text-[20px] text-ink2">{card.xStockSymbol}</span>
        </p>
        <p className="caption mt-3">
          Bought for {inr.format(AMOUNT_INR)} from {short}
        </p>
        <a
          href={`https://solscan.io/tx/${txid}`}
          target="_blank"
          rel="noopener noreferrer"
          className="action-text mt-3 inline-block break-all text-[14px]"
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
          className="action mt-6 block w-full px-5 py-4 text-center text-[15px]"
        >
          Share as a Blink on X
        </a>
        <p className="credit mt-3 break-all">{shareUrl}</p>
      </div>
    );
  }

  const busy =
    pending ||
    phase === "quoting" ||
    phase === "signing" ||
    phase === "confirming";

  return (
    <div className="mt-4">
      <button
        type="button"
        onClick={onTap}
        disabled={busy}
        className="action mt-6 w-full px-5 py-4 text-[16px] disabled:opacity-50 lg:mt-10"
      >
        {pending
          ? "Connecting your wallet…"
          : phase === "quoting"
            ? "Getting a live quote…"
            : phase === "signing"
              ? "Confirm in your wallet…"
              : phase === "confirming"
                ? "Waiting for the network…"
                : `Own ${inr.format(AMOUNT_INR)} of ${card.brand}`}
      </button>

      {connected && publicKey ? (
        <div className="caption mt-4 flex items-center justify-between">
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
        <p className="caption mt-4">
          One tap connects your wallet and builds the swap
        </p>
      )}

      {/*
        The shortfall. Shown instead of opening the wallet, because the wallet
        dialog would only fail. It names the figure to add and hands over the
        address, which are the two things that actually unblock the buy.
      */}
      {needFunds && publicKey ? (
        <div className="mt-4">
          <p className="text-[14px] leading-relaxed" style={{ color: "var(--down)" }}>
            {needFunds.needInr > 0
              ? `This wallet needs about ${inr.format(Math.ceil(needFunds.needInr))} of SOL to buy.`
              : `This wallet needs about ${needFunds.needSol.toFixed(4)} SOL to buy.`}
          </p>
          <p className="caption mt-1">
            It has {needFunds.haveSol.toFixed(4)} SOL. Send SOL to this address, then
            tap again.
          </p>
          <div className="mt-3 flex items-center gap-3">
            <code className="caption break-all text-ink">{publicKey.toBase58()}</code>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard
                  ?.writeText(publicKey.toBase58())
                  .then(() => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  })
                  .catch(() => {});
              }}
              className="action-ghost shrink-0 px-3 py-1.5 text-[13px]"
            >
              {copied ? "Copied" : "Copy address"}
            </button>
          </div>
        </div>
      ) : null}

      {phase === "error" && error ? (
        <div className="mt-4">
          <p className="text-[14px] leading-relaxed" style={{ color: "var(--down)" }}>
            {error}
          </p>
          {/*
            The checkability link. A timeout leaves the outcome genuinely
            unknown from here, so the one useful thing this screen can offer is
            the means to look it up rather than a claim it cannot support.
          */}
          {unconfirmed ? (
            <a
              href={`https://solscan.io/tx/${unconfirmed}`}
              target="_blank"
              rel="noopener noreferrer"
              className="action-text mt-3 inline-block text-[14px] underline underline-offset-4"
            >
              {unconfirmedSettled
                ? "View this transaction on Solscan ↗"
                : "Check this transaction on Solscan ↗"}
            </a>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

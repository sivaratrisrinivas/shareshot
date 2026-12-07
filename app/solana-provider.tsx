"use client";

/**
 * Wallet providers for the app.
 *
 * Deliberately scoped to Phantom (the brief's mobile path: the demo runs inside
 * Phantom's in-app browser). Solana wallet-adapter is used so the app works with
 * any injected wallet, but only Phantom is registered — adding more adapters
 * would mean shipping more client JS for no demo value.
 *
 * `autoConnect` is off: a fresh visitor should see "Connect wallet", not a
 * surprise prompt, and Phantom's in-app browser re-connects silently anyway.
 */

import { useMemo, type ReactNode } from "react";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";

const RPC_ENDPOINT =
  process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com";

export default function SolanaProvider({ children }: { children: ReactNode }) {
  // PhantomWalletAdapter keeps internal state; build it once.
  const wallets = useMemo(() => [new PhantomWalletAdapter()], []);

  return (
    <ConnectionProvider endpoint={RPC_ENDPOINT}>
      <WalletProvider wallets={wallets} autoConnect={false}>
        {children}
      </WalletProvider>
    </ConnectionProvider>
  );
}

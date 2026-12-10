import type { Metadata, Viewport } from "next";
import { Inter, Roboto_Mono } from "next/font/google";
import "./globals.css";
import SolanaProvider from "./solana-provider";

/**
 * The type is the taste's, not a default.
 *
 * Instagram sets Instagram Sans (and Optimistic) for everything, and Optimistic
 * Mono for meta. Both are licensed, so these are the closest open pairs:
 *   Instagram Sans / Optimistic -> Inter
 *   Optimistic Mono             -> Roboto Mono
 *
 * The design canvases these were measured from used to live in taste/ on this
 * branch. They now sit on the design-taste-reference branch, so this tree
 * carries the decision without carrying 888K of reference material.
 */
const sans = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const mono = Roboto_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400"],
});

/**
 * Canonical origin, so relative OG image paths resolve to absolute URLs.
 *
 * Without this, Next guesses from the request and warns on every build, and a
 * share preview on X points at localhost. `NEXT_PUBLIC_APP_URL` is the same var
 * lib/blink.ts reads for Blink icon and link URLs, so the app has one place to
 * set its own origin. VERCEL_URL is the per-deployment host and would change
 * with every deploy, which is why the stable alias is preferred.
 */
function metadataBase(): URL {
  const explicit = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (explicit) return new URL(explicit);
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return new URL(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  }
  return new URL("http://localhost:3000");
}

export const metadata: Metadata = {
  metadataBase: metadataBase(),
  title: "Shareshot — Snap it, own it",
  description:
    "Point your phone at anything you own and buy a slice of the company that made it, as a tokenized stock on Solana. Powered by CoinGecko data.",
  applicationName: "Shareshot",
  openGraph: {
    title: "Shareshot — Snap it, own it",
    description:
      "Snap a product you own. Own a piece of the company that made it, even while Nasdaq sleeps.",
    type: "website",
    images: [{ url: "/blink-icon.png", width: 512, height: 512 }],
  },
  twitter: {
    card: "summary",
    title: "Shareshot — Snap it, own it",
    description:
      "Snap a product you own. Own a piece of the company that made it, even while Nasdaq sleeps.",
    images: ["/blink-icon.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} h-full`}>
      <body className="min-h-full flex flex-col">
        <SolanaProvider>{children}</SolanaProvider>
      </body>
    </html>
  );
}

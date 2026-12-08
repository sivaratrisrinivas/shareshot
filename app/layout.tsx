import type { Metadata, Viewport } from "next";
import { Inter, Roboto_Mono } from "next/font/google";
import "./globals.css";
import SolanaProvider from "./solana-provider";

/**
 * The type is the taste's, not a default: see taste/instagram/index.html.
 *
 * Instagram sets Instagram Sans (and Optimistic) for everything, and Optimistic
 * Mono for meta. Both are licensed, so these are the closest open pairs the
 * canvas records as swaps:
 *   Instagram Sans / Optimistic -> Inter
 *   Optimistic Mono             -> Roboto Mono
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

export const metadata: Metadata = {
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

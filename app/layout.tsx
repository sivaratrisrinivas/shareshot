import type { Metadata, Viewport } from "next";
import { Inter_Tight, Fraunces, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import SolanaProvider from "./solana-provider";

/**
 * The type is the taste's, not a default: see taste/fal-ai/index.html.
 *
 * fal.ai sets Focal Web (a grotesque), Focal Text (a serif for prose) and Hal
 * Timezone Mono. All three are licensed, so these are the closest open pairs
 * the canvas records as swaps:
 *   Focal Web       -> Inter Tight
 *   Focal Text      -> Fraunces
 *   Hal Timezone    -> IBM Plex Mono
 */
const display = Inter_Tight({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const body = Fraunces({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
});

const mono = IBM_Plex_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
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
  },
};

export const viewport: Viewport = {
  themeColor: "#403700",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${body.variable} ${mono.variable} h-full`}
    >
      <body className="min-h-full flex flex-col">
        <SolanaProvider>{children}</SolanaProvider>
      </body>
    </html>
  );
}

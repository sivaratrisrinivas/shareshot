/**
 * Proxy (Next 16's rename of middleware).
 *
 * Its one job here is to return a real HTTP 404 for /own/<unknown-ticker>.
 *
 * Why this is needed: with `cacheComponents` on, Next sends the prerendered
 * shell before the page's `notFound()` runs, and sending the shell fixes the
 * status at 200. The page still renders the 404 UI and adds a `noindex` meta
 * tag, but the status line says 200. The Next docs describe this and recommend
 * checking in Proxy before streaming starts, which is what this does.
 *
 * The check is a Set lookup over the curated table, so it stays fast: Proxy
 * runs on every matched request and the docs warn against fetching in it.
 */

import { NextResponse, type NextRequest } from "next/server";
import { LISTED_BRANDS } from "@/lib/tickers";

/** Uppercased tickers, the only valid /own/<ticker> values. */
const VALID = new Set(LISTED_BRANDS.map((b) => b.usTicker.toUpperCase()));

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const prefix = "/own/";
  if (!path.startsWith(prefix)) return NextResponse.next();

  const ticker = decodeURIComponent(path.slice(prefix.length)).toUpperCase();
  if (VALID.has(ticker)) return NextResponse.next();

  return new NextResponse("This page could not be found.", {
    status: 404,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

export const config = {
  // Only /own paths need this. Static assets are excluded by the pattern.
  matcher: "/own/:ticker*",
};

/**
 * GET/POST /api/actions/buy/<TICKER> — the Blink endpoint, addressed by path.
 *
 * This is where actions.json sends a share link. Per the Actions spec, a `*`
 * in `apiPath` is replaced by the segment the `*` in `pathPattern` captured,
 * so `/own/KO` maps to `/api/actions/buy/KO`. Query parameters on the share
 * link (`?input=USDC`) are carried across by the Blink client.
 *
 * It holds no logic of its own: it moves the ticker into `?ticker=` and hands
 * the request to ../route.ts, so the in-path and query forms can never build
 * different transactions.
 */

import type { NextRequest } from "next/server";
import { GET as getByQuery, POST as postByQuery, OPTIONS } from "../route";

export const maxDuration = 45;

/** The same URL with the path ticker moved into `?ticker=`. */
function queryUrl(request: Request, ticker: string): URL {
  const url = new URL(request.url);
  url.pathname = "/api/actions/buy";
  url.searchParams.set("ticker", decodeURIComponent(ticker));
  return url;
}

export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/api/actions/buy/[ticker]">
) {
  const { ticker } = await ctx.params;
  return getByQuery(new Request(queryUrl(request, ticker), { headers: request.headers }));
}

export async function POST(
  request: NextRequest,
  ctx: RouteContext<"/api/actions/buy/[ticker]">
) {
  const { ticker } = await ctx.params;
  // The body is read once and passed on as text, because a streamed body
  // cannot be handed to a second Request without extra options.
  const body = await request.text();
  return postByQuery(
    new Request(queryUrl(request, ticker), {
      method: "POST",
      headers: request.headers,
      body,
    })
  );
}

export { OPTIONS };

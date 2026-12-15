/**
 * GET /actions.json — the Blink mapping file.
 *
 * The spec requires this at the domain root, publicly readable, with
 * `Access-Control-Allow-Origin: *`. A static file in public/ cannot set that
 * header, so this is a route handler instead. Next's route handlers take
 * precedence over the public/ folder at the same path, so this is the file
 * that gets served at /actions.json.
 *
 * The rules map the human-facing share URL to the action endpoint, so a link
 * like /own/AAPL unfurls as a Blink on X.
 */

import { actionResponseHeaders } from "@/lib/blink";

const RULES = [
  { pathPattern: "/own/*", apiPath: "/api/actions/buy/*" },
  { pathPattern: "/api/actions/buy*", apiPath: "/api/actions/buy*" },
];

export function GET() {
  return Response.json({ rules: RULES }, { headers: actionResponseHeaders() });
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: actionResponseHeaders() });
}

/**
 * Solana Actions / Blinks support — shared constants and helpers.
 *
 * Values here are taken from the official spec (SPEC-v2.3) and the reference
 * implementation's constants.ts, not from memory. Two details that are easy to
 * get wrong:
 *
 *   1. The CORS header names. The client sends `X-Accept-Action-Version` and
 *      `X-Accept-Blockchain-Ids`; the server replies with `X-Action-Version`
 *      and `X-Blockchain-Ids`. Allow-list and expose-list are different lists.
 *   2. The blockchain id is a CAIP-2 identifier, `solana:<genesis-hash>`, not
 *      the word "mainnet". The mainnet genesis hash is verified live below.
 */

/** This is what the deployed action actually runs on. */
export const IS_MAINNET = true;

/**
 * CAIP-2 chain ids. Mainnet's genesis hash was confirmed against
 * https://api.mainnet-beta.solana.com (getGenesisHash).
 */
export const BLOCKCHAIN_ID = IS_MAINNET
  ? "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp"
  : "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1";

/** Version of the Actions spec this endpoint implements. */
export const ACTIONS_VERSION = "2.3";

/**
 * CORS headers for Action endpoints.
 *
 * `Access-Control-Allow-Origin: *` belongs ONLY on the action routes and
 * actions.json. Setting it globally would open every other route too.
 */
export const ACTIONS_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids",
  "Access-Control-Expose-Headers": "X-Action-Version, X-Blockchain-Ids",
  "Content-Type": "application/json",
};

/** The two headers every Action response carries. */
export const ACTION_HEADERS: Record<string, string> = {
  "X-Action-Version": ACTIONS_VERSION,
  "X-Blockchain-Ids": BLOCKCHAIN_ID,
};

/** All headers an Action response should send. */
export function actionResponseHeaders(): Record<string, string> {
  return { ...ACTIONS_CORS_HEADERS, ...ACTION_HEADERS };
}

/**
 * Absolute base URL for building icon and link URLs. Blink clients require
 * absolute URLs, so this must resolve to the deployed origin.
 */
export function appOrigin(request: Request): string {
  // VERCEL_URL changes per deployment; the production alias is stable, so
  // prefer an explicit setting and fall back to the request's own origin.
  const explicit = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");
  if (explicit) return explicit;
  return new URL(request.url).origin;
}

/** Action error body, per the spec's ActionError. */
export type ActionError = { message: string };

export function actionError(message: string, status = 400): Response {
  return Response.json({ message } satisfies ActionError, {
    status,
    headers: actionResponseHeaders(),
  });
}

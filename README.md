# Shareshot

Snap a product you own, and buy a slice of the company that made it, as a
tokenized stock on Solana. Works at any hour, including when Nasdaq is closed.

Live: https://shareshot-two.vercel.app

## What it does

Point your phone at something you own. The app reads the label with a vision
model, matches it against a curated table of 23 tokenized stocks, and shows the
live price of the company behind it. One tap buys Rs 50 of that company.

Two things it is careful about:

- **It never invents data.** If the vision model cannot identify the product, or
  the company is not in the curated table, it says so and offers the closest
  listed peer instead of guessing. If a price history is too short to compute
  the "what if" line, that line says it is unavailable rather than showing zero.
- **It never holds a key.** The server builds an unsigned transaction. The
  wallet signs it on the device. The server cannot move funds on its own.

## Architecture

```
photo
  |
  v
POST /api/identify -----> downscale (sharp) --> vision model --> brand
  |                                                             |
  |                                                             v
  |                                        curated table (lib/tickers.ts, 23 brands)
  |                                                             |
  v                                                             v
POST /api/swap/quote <-------------------------------- CoinGecko price (INR, live)
  |
  v
POST /api/swap/build -----> Jupiter quote + unsigned transaction
  |
  v
wallet signs on device -----> broadcast -----> confirm -----> Solscan link
```

The client never sends a raw mint. It sends a curated brand id, so no route can
be turned into a generic swap proxy.

### Routes

| Route | Purpose |
|---|---|
| `GET /` | The app: snap, then the result card |
| `GET /own/[ticker]` | Human-facing share page; the URL a Blink unfurls from |
| `POST /api/identify` | Photo in, brand out. Downscales, then calls the vision model |
| `GET /api/price?id=` | Live card data for one curated brand |
| `POST /api/swap/quote` | Jupiter quote for Rs N of SOL or USDC |
| `POST /api/swap/build` | Unsigned transaction for the wallet to sign |
| `GET /actions.json` | Blink rules: maps `/own/*` to the action endpoint |
| `GET,POST /api/actions/buy` | The Blink action itself |
| `proxy.ts` | Returns a real 404 for an unknown ticker |

### Notable details

- **`proxy.ts` is load-bearing.** With `cacheComponents` on, Next streams the
  prerendered shell before the page's `notFound()` runs, which fixes the status
  at 200. The Proxy checks the ticker before streaming and returns a true 404.
  Turning it off would silently break `/own/NOPE`.
- **Payment token is selectable.** SOL or USDC, defaulting to SOL, because a
  freshly funded wallet holds SOL and nothing else. On the Blink, `?input=USDC`
  changes it, and the href the GET returns carries the choice forward so the
  description and the transaction cannot name different tokens.
- **The buy checks the balance first.** A wallet that cannot cover the swap is
  told the figure to add, with a copy button, instead of being walked into a
  wallet dialog that was going to fail.

## Setup

```bash
npm install
cp .env.example .env.local     # then fill in the values
npm run dev
```

`.env.local` is gitignored. Every value in it is a secret except the RPC URL,
which is public by design because the browser reads it.

### Environment

| Variable | Needed for | Notes |
|---|---|---|
| `COINGECKO_API_KEY` | Every price | Server-only. Never prefix with `NEXT_PUBLIC_` |
| `COINGECKO_KEY_MODE` | Key type | `header` for a demo key, `pro-header` for Pro/Analyst |
| `COINGECKO_BASE_URL` | Pinning a host | Optional |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | Wallet send and confirm | See below |
| `JUPITER_BASE_URL` | Swaps | Public endpoint, no key |
| `VISION_PROVIDER` | Identify | `anthropic` (default) or `google` |
| `VISION_API_KEY` | Identify | Server-only |
| `VISION_MODEL` | Identify | Optional override |
| `NEXT_PUBLIC_APP_URL` | Blinks and metadata | The stable production origin |

**On the RPC endpoint.** Do not leave it at the public
`api.mainnet-beta.solana.com`. It answers a bare request with 200 and the same
request with a browser `Origin` header with 403, and this app calls it from the
browser. Use a keyed endpoint, free tier is enough. `solana-rpc.publicnode.com`
looks like a fix and is not: it accepts browsers but returns the slot instead of
the block height when `getBlockHeight` is called with a params array, which is
how web3.js calls it. Every confirmation then looks expired.

## Checks

```bash
npm run lint
npx tsc --noEmit
npm run build

# Dry-run the swap path for all 23 brands, no signing and no money spent
npx tsx scripts/verify-swap.ts
npx tsx scripts/verify-swap.ts --input USDC
```

`verify-swap.ts` builds a real unsigned mainnet transaction per brand and
dry-runs it with `simulateTransaction`, which executes the whole instruction
sequence against live chain state. A pass means the transaction a wallet would
sign is valid.

It is not a swap. Nothing is signed, nothing is broadcast. A real signed mainnet
swap is the only thing that proves the flow end to end.

## Stack

- Next 16.5 (App Router, Cache Components, Turbopack), React 19
- Tailwind CSS 4
- `@solana/web3.js`, `@solana/wallet-adapter-phantom`
- `sharp` for the identify downscale
- CoinGecko for prices, Jupiter for swap routes, a hosted vision model for identify

No database. Nothing is stored; a photo is downscaled in memory and never
written to disk.

---

Data by Coingecko API

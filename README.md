<div align="center">

<img src="public/mark.png" width="72" alt="Shareshot mark" />

# Shareshot

### Snap your Coke can, own a slice of Coca-Cola. Rs 50, on Solana, even when Wall Street shuts for the weekend.

<em>Like buying a samosa from the shop that made it, except you get a piece of the shop.</em>

<a href="https://shareshot-two.vercel.app"><img alt="Live" src="https://img.shields.io/badge/Live-shareshot--two.vercel.app-5EE6A8?style=for-the-badge&labelColor=0A0B0D" /></a>
<a href="https://youtu.be/xiae8TVFt6A"><img alt="Demo" src="https://img.shields.io/badge/Demo-video-FF0000?style=for-the-badge&labelColor=0A0B0D&logo=youtube&logoColor=white" /></a>
<a href="https://github.com/sivaratrisrinivas/shareshot"><img alt="GitHub" src="https://img.shields.io/badge/GitHub-repo-F5F5F7?style=for-the-badge&labelColor=0A0B0D&logo=github&logoColor=white" /></a>

<img alt="CoinGecko API" src="https://img.shields.io/badge/CoinGecko_API-8DC63F?style=flat-square&logo=coingecko&logoColor=white" />
<img alt="Solana" src="https://img.shields.io/badge/Solana-mainnet-9945FF?style=flat-square&logo=solana&logoColor=white" />
<img alt="Jupiter" src="https://img.shields.io/badge/Jupiter-swap-1A1A1A?style=flat-square" />
<img alt="Next.js" src="https://img.shields.io/badge/Next.js_16-000?style=flat-square&logo=nextdotjs&logoColor=white" />
<img alt="React" src="https://img.shields.io/badge/React_19-20232A?style=flat-square&logo=react&logoColor=61DAFB" />
<img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" />
<img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind_4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" />
<img alt="Vercel" src="https://img.shields.io/badge/Vercel-000?style=flat-square&logo=vercel&logoColor=white" />

<sub>Built for the Long Tail hackathon (CoinGecko API x Superteam x Solana), Consumer Apps track.</sub>

</div>

<div align="center">
<a href="https://youtu.be/xiae8TVFt6A"><img src="https://img.youtube.com/vi/xiae8TVFt6A/maxresdefault.jpg" width="780" alt="Watch the Shareshot demo" /></a>
<br/><sub>The demo on Solana mainnet. Click to watch on YouTube.</sub>
</div>

## What it does

Point your phone at the brand on something you own: an iPhone, a Coke can, a
Visa card. A vision model reads the logo and matches it to one of 23 US
companies that trade on Solana as tokenized stocks (xStocks). The app shows the
live price from CoinGecko, and one tap buys Rs 50 of that company with your own
wallet.

Nasdaq trades 23 hours a day on weekdays since 6 December 2026, but it still
closes from Friday 8pm to Sunday 9pm New York time. xStocks trade on-chain at
every hour, so the buy works on a Saturday too.

<table>
<tr>
<td width="50%" valign="top">

**Reads the brand, not a guess.** The model can only pick from the 23-stock
table, and the app looks the ticker up itself, so a made-up ticker can never
reach the screen. A brand with no xStock, like Amul, gets an honest "not
listed" and the closest listed company instead.

</td>
<td width="50%" valign="top">

**Live CoinGecko numbers.** Price in rupees and dollars, how fresh it is, and
what Rs 5,000 put in a year ago would be worth today next to Bitcoin. If
CoinGecko has nothing, the card says "unavailable" instead of showing zero.

</td>
</tr>
<tr>
<td width="50%" valign="top">

**Your wallet signs, not the server.** The server builds an unsigned Jupiter
swap. Phantom signs it on the phone. Before that, the app checks the SOL
balance and tells you how much to add if you're short.

</td>
<td width="50%" valign="top">

**Share links that buy.** Every stock has `/own/<TICKER>`. Through
`actions.json` it is a Solana Action, so Blink-aware wallets show it as a buy
button on X.

</td>
</tr>
</table>

## Screenshots

Frames from the recorded demo on Solana mainnet.

<table>
<tr>
<td width="50%" valign="top"><img src=".github/assets/home.jpg" alt="Home screen with the snap button" /><br/><sub>One button. The grey line says what Nasdaq is doing right now; the credit line is on every screen.</sub></td>
<td width="50%" valign="top"><img src=".github/assets/reading.jpg" alt="Reading the label" /><br/><sub>The photo is shrunk to 1024px in memory and sent to the vision model. It is never stored.</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src=".github/assets/result.jpg" alt="Result card for Coca-Cola" /><br/><sub>Coca-Cola matched to KO at 98%. Live CoinGecko price in INR and USD, and the one-year "what if" next to Bitcoin.</sub></td>
<td width="50%" valign="top"><img src=".github/assets/balance-check.jpg" alt="Balance check showing the wallet is short" /><br/><sub>The demo wallet holds 0 SOL, so the app names the shortfall and the address instead of opening a wallet prompt that would fail.</sub></td>
</tr>
</table>

## Architecture

```mermaid
flowchart LR
    phone["Phone browser<br/>Phantom in-app"]

    subgraph server["Next.js on Vercel (server only)"]
        identify["POST /api/identify"]
        downscale["sharp<br/>1024px, in memory"]
        table["Curated table<br/>23 xStocks"]
        quote["POST /api/swap/quote"]
        build["POST /api/swap/build"]
        actions["GET /actions.json"]
        blink["GET, POST /api/actions/buy"]
        proxy["proxy.ts<br/>404 for unknown ticker"]
    end

    subgraph external["Outside services"]
        vision["Vision model"]
        cg["CoinGecko API<br/>/simple/price<br/>/coins/id/market_chart"]
        jup["Jupiter Swap API"]
        rpc["Solana mainnet RPC"]
    end

    x["Post on X<br/>/own/TICKER"]

    phone -- photo --> identify
    identify --> downscale --> vision
    vision -- brand id --> table
    table -- coin id --> cg
    cg -- price and 365-day history --> phone
    phone -- brand id --> quote
    quote -- SOL/INR rate --> cg
    quote --> jup
    phone -- SOL balance --> rpc
    phone -- brand id and public key --> build
    build --> jup
    build -- unsigned transaction --> phone
    phone -- signed in Phantom --> rpc

    x --> proxy
    x --> actions --> blink
    blink --> cg
    blink --> jup

    classDef client fill:#14141a,stroke:#62d8f8,color:#f5f5f7
    classDef route fill:#0e0e12,stroke:#9982fa,color:#f5f5f7
    classDef ext fill:#0e0e12,stroke:#fdcc42,color:#f5f5f7
    class phone,x client
    class identify,downscale,table,quote,build,actions,blink,proxy route
    class vision,cg,jup,rpc ext
```

The browser only ever sends a curated brand id, never a raw mint, so no route
can be turned into a general swap proxy. The CoinGecko and vision keys are read
on the server and never reach the bundle.

<details>
<summary><b>The buy, step by step</b></summary>

```mermaid
sequenceDiagram
    autonumber
    actor U as You
    participant A as App (browser)
    participant S as Shareshot server
    participant C as CoinGecko
    participant J as Jupiter
    participant W as Phantom
    participant R as Solana RPC

    U->>A: Tap "Own Rs 50"
    A->>S: POST /api/swap/quote (brand id)
    S->>C: /simple/price solana in INR
    S->>J: Quote SOL to xStock for Rs 50
    S-->>A: Amount in lamports, rate
    A->>R: getBalance
    alt Not enough SOL
        A-->>U: "Needs about Rs N of SOL", address, copy button
    else Enough SOL
        A->>S: POST /api/swap/build (brand id, public key)
        S->>J: Build swap transaction
        S-->>A: Unsigned transaction
        A->>W: Sign on device
        W->>R: Send
        A->>R: Confirm against the transaction's own blockhash
        A-->>U: Tokens received, Solscan link, share as a Blink
    end
```

</details>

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
| `GET,POST /api/actions/buy` | The Blink action itself. `?input=USDC` pays with USDC |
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

## Build context

What this hackathon build does and does not prove, as of 15 December 2026:

- **No real swap yet.** `verify-swap.ts` dry-runs the transaction for all 23
  stocks against mainnet, but the demo wallet was never funded, so the demo
  stops at the balance check. A signed mainnet swap is the one thing still
  unproven end to end.
- **Vision accuracy is a best case.** 28 of 29 test photos matched the right
  company and ticker, but they were clean web product shots, not phone photos.
  None of the 7 unlisted Indian brands was ever reported as listed.
- **Large photos fail.** Vercel rejects uploads above about 4.4 MB before the
  route runs, and the app then says it could not reach the server.
- **One wallet, one token in the app.** Only Phantom is registered, and the
  in-app buy pays with SOL. USDC works through the Blink with `?input=USDC`.

---

Data by Coingecko API

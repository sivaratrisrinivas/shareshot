/**
 * Curated table: brand → parent company → US ticker → xStock on Solana → CoinGecko ID.
 *
 * Every entry passed all three kill checks before being listed:
 *   1. live price on CoinGecko
 *   2. 365-day INR history (needed for the "what if" line)
 *   3. a real Jupiter route, USDC → the Solana mint, with <5% price impact at ~$0.60
 *
 * Validated 2026-12-07 against the public CoinGecko and Jupiter APIs.
 * The vision step is constrained to this table so it cannot invent a ticker.
 *
 * Only names here are tradable in-app. Re-run the validator before adding one.
 */

export type ListedBrand = {
  /** CoinGecko coin id (e.g. "apple-xstock"). */
  coingeckoId: string;
  /** What the user snaps and sees, e.g. "iPhone" → brand below. */
  brand: string;
  /** Legal parent company shown on the result card. */
  parentCompany: string;
  /** The listed US ticker, for recognition. */
  usTicker: string;
  /** Symbol of the tokenized stock as traded on Solana, e.g. "AAPLX". */
  xStockSymbol: string;
  /** Solana mint address of the xStock. */
  mint: string;
  /** Category, used by the not-tokenized fallback to suggest a peer. */
  category: string;
  /** Natural-language product hints the vision step can match on. */
  products: string[];
};

/**
 * Frozen once validated. Prices and history are always fetched live — never
 * hard-code a price into this table.
 */
export const LISTED_BRANDS: ListedBrand[] = [
  {
    coingeckoId: "apple-xstock",
    brand: "Apple",
    parentCompany: "Apple Inc.",
    usTicker: "AAPL",
    xStockSymbol: "AAPLX",
    mint: "XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp",
    category: "Tech",
    products: ["iphone", "ipad", "macbook", "airpods", "apple watch", "imac"],
  },
  {
    coingeckoId: "microsoft-xstock",
    brand: "Microsoft",
    parentCompany: "Microsoft Corp.",
    usTicker: "MSFT",
    xStockSymbol: "MSFTX",
    mint: "XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX",
    category: "Tech",
    products: ["xbox", "surface", "windows", "office", "microsoft"],
  },
  {
    coingeckoId: "nvidia-xstock",
    brand: "NVIDIA",
    parentCompany: "NVIDIA Corp.",
    usTicker: "NVDA",
    xStockSymbol: "NVDAX",
    mint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh",
    category: "Tech",
    products: ["geforce", "graphics card", "gpu", "rtx"],
  },
  {
    coingeckoId: "intel-xstock",
    brand: "Intel",
    parentCompany: "Intel Corp.",
    usTicker: "INTC",
    xStockSymbol: "INTCX",
    mint: "XshPgPdXFRWB8tP1j82rebb2Q9rPgGX37RuqzohmArM",
    category: "Tech",
    products: ["intel", "core i5", "core i7", "processor", "cpu"],
  },
  {
    coingeckoId: "broadcom-xstock",
    brand: "Broadcom",
    parentCompany: "Broadcom Inc.",
    usTicker: "AVGO",
    xStockSymbol: "AVGOX",
    mint: "XsgSaSvNSqLTtFuyWPBhK9196Xb9Bbdyjj4fH3cPJGo",
    category: "Tech",
    products: ["broadcom", "wi-fi chip", "router chip"],
  },
  {
    coingeckoId: "oracle-xstock",
    brand: "Oracle",
    parentCompany: "Oracle Corp.",
    usTicker: "ORCL",
    xStockSymbol: "ORCLX",
    mint: "XsjFwUPiLofddX5cWFHW35GCbXcSu1BCUGfxoQAQjeL",
    category: "Tech",
    products: ["oracle", "java", "mysql"],
  },
  {
    coingeckoId: "salesforce-xstock",
    brand: "Salesforce",
    parentCompany: "Salesforce Inc.",
    usTicker: "CRM",
    xStockSymbol: "CRMX",
    mint: "XsczbcQ3zfcgAEt9qHQES8pxKAVG5rujPSHQEXi4kaN",
    category: "Tech",
    products: ["salesforce", "slack"],
  },
  {
    coingeckoId: "palantir-xstock",
    brand: "Palantir",
    parentCompany: "Palantir Technologies",
    usTicker: "PLTR",
    xStockSymbol: "PLTRX",
    mint: "XsoBhf2ufR8fTyNSjqfU71DYGaE6Z3SUGAidpzriAA4",
    category: "Tech",
    products: ["palantir", "foundry", "gotham"],
  },
  {
    coingeckoId: "netflix-xstock",
    brand: "Netflix",
    parentCompany: "Netflix Inc.",
    usTicker: "NFLX",
    xStockSymbol: "NFLXX",
    mint: "XsEH7wWfJJu2ZT3UCFeVfALnVA6CP5ur7Ee11KmzVpL",
    category: "Entertainment",
    products: ["netflix", "streaming", "netflix box"],
  },
  {
    coingeckoId: "visa-xstock",
    brand: "Visa",
    parentCompany: "Visa Inc.",
    usTicker: "V",
    xStockSymbol: "VX",
    mint: "XsqgsbXwWogGJsNcVZ3TyVouy2MbTkfCFhCGGGcQZ2p",
    category: "Fintech",
    products: ["visa", "visa card", "debit card"],
  },
  {
    coingeckoId: "mastercard-xstock",
    brand: "Mastercard",
    parentCompany: "Mastercard Inc.",
    usTicker: "MA",
    xStockSymbol: "MAX",
    mint: "XsApJFV9MAktqnAc6jqzsHVujxkGm9xcSUffaBoYLKC",
    category: "Fintech",
    products: ["mastercard", "master card"],
  },
  {
    coingeckoId: "coca-cola-xstock",
    brand: "Coca-Cola",
    parentCompany: "The Coca-Cola Company",
    usTicker: "KO",
    xStockSymbol: "KOX",
    mint: "XsaBXg8dU5cPM6ehmVctMkVqoiRG2ZjMo1cyBJ3AykQ",
    category: "Drinks",
    products: ["coca cola", "coke", "sprite", "fanta", "thums up", "limca", "maaza"],
  },
  {
    coingeckoId: "pepsico-xstock",
    brand: "PepsiCo",
    parentCompany: "PepsiCo Inc.",
    usTicker: "PEP",
    xStockSymbol: "PEPX",
    mint: "Xsv99frTRUeornyvCfvhnDesQDWuvns1M852Pez91vF",
    category: "Drinks",
    products: ["pepsi", "lays", "lays chips", "kurkure", "mountain dew", "gatorade"],
  },
  {
    coingeckoId: "mcdonald-s-xstock",
    brand: "McDonald's",
    parentCompany: "McDonald's Corp.",
    usTicker: "MCD",
    xStockSymbol: "MCDX",
    mint: "XsqE9cRRpzxcGKDXj1BJ7Xmg4GRhZoyY1KpmGSxAWT2",
    category: "Food",
    products: ["mcdonalds", "mcdonald's", "big mac", "mccafe"],
  },
  {
    coingeckoId: "procter-gamble-xstock",
    brand: "Procter & Gamble",
    parentCompany: "Procter & Gamble",
    usTicker: "PG",
    xStockSymbol: "PGX",
    mint: "XsYdjDjNUygZ7yGKfQaB6TxLh2gC6RRjzLtLAGJrhzV",
    category: "Household",
    products: ["gillette", "tide", "head & shoulders", "oral b", "pampers"],
  },
  {
    coingeckoId: "tesla-xstock",
    brand: "Tesla",
    parentCompany: "Tesla Inc.",
    usTicker: "TSLA",
    xStockSymbol: "TSLAX",
    mint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB",
    category: "Cars",
    products: ["tesla", "model 3", "model y", "cybertruck"],
  },
  {
    coingeckoId: "home-depot-xstock",
    brand: "Home Depot",
    parentCompany: "The Home Depot",
    usTicker: "HD",
    xStockSymbol: "HDX",
    mint: "XszjVtyhowGjSC5odCqBpW1CtXXwXjYokymrk7fGKD3",
    category: "Retail",
    products: ["home depot", "hdx", "paint", "tools"],
  },
  {
    coingeckoId: "amazon-xstock",
    brand: "Amazon",
    parentCompany: "Amazon.com Inc.",
    usTicker: "AMZN",
    xStockSymbol: "AMZNX",
    mint: "Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg",
    category: "Retail",
    products: ["amazon", "echo", "alexa", "kindle", "prime", "amazon package"],
  },
  {
    coingeckoId: "pfizer-xstock",
    brand: "Pfizer",
    parentCompany: "Pfizer Inc.",
    usTicker: "PFE",
    xStockSymbol: "PFEX",
    mint: "XsAtbqkAP1HJxy7hFDeq7ok6yM43DQ9mQ1Rh861X8rw",
    category: "Pharmacy",
    products: ["pfizer", "drug", "tablet"],
  },
  {
    coingeckoId: "abbott-xstock",
    brand: "Abbott",
    parentCompany: "Abbott Laboratories",
    usTicker: "ABT",
    xStockSymbol: "ABTX",
    mint: "XsHtf5RpxsQ7jeJ9ivNewouZKJHbPxhPoEy6yYvULr7",
    category: "Pharmacy",
    products: ["abbott", "ensure", "pediasure", "similac"],
  },
  {
    coingeckoId: "eli-lilly-xstock",
    brand: "Eli Lilly",
    parentCompany: "Eli Lilly and Company",
    usTicker: "LLY",
    xStockSymbol: "LLYX",
    mint: "Xsnuv4omNoHozR6EEW5mXkw8Nrny5rB3jVfLqi6gKMH",
    category: "Pharmacy",
    products: ["lilly", "ozempic brand", "mounjaro"],
  },
  {
    coingeckoId: "novo-nordisk-xstock",
    brand: "Novo Nordisk",
    parentCompany: "Novo Nordisk",
    usTicker: "NVO",
    xStockSymbol: "NVOX",
    mint: "XsfAzPzYrYjd4Dpa9BU3cusBsvWfVB9gBcyGC87S57n",
    category: "Pharmacy",
    products: ["novo nordisk", "ozempic", "semaglutide"],
  },
  {
    coingeckoId: "astrazeneca-xstock",
    brand: "AstraZeneca",
    parentCompany: "AstraZeneca",
    usTicker: "AZN",
    xStockSymbol: "AZNX",
    mint: "Xs3ZFkPYT2BN7qBMqf1j1bfTeTm1rFzEFSsQ1z3wAKU",
    category: "Pharmacy",
    products: ["astrazeneca", "covid vaccine", "cytarz"],
  },
];

/** Look up by Solana mint (the stable key for the swap path). */
export function byMint(mint: string): ListedBrand | undefined {
  return LISTED_BRANDS.find((b) => b.mint === mint);
}

/** Look up by CoinGecko id. */
export function byCoingeckoId(id: string): ListedBrand | undefined {
  return LISTED_BRANDS.find((b) => b.coingeckoId === id);
}

/**
 * Free-text match used by the not-tokenized fallback: find a listed brand whose
 * product hints contain the query. Returns undefined when nothing is close.
 */
export function byProduct(query: string): ListedBrand | undefined {
  const q = query.trim().toLowerCase();
  if (!q) return undefined;
  return LISTED_BRANDS.find((b) => b.products.some((p) => q.includes(p)));
}
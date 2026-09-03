import { formatUnits } from "viem";

const PRICE_DECIMALS = 8;
const PRICE_SCALE = 10n ** BigInt(PRICE_DECIMALS);
const XMR_ATOMIC_SCALE = 1_000_000_000_000n;
const ETH_WEI_SCALE = 1_000_000_000_000_000_000n;
const BASIS_POINTS = 10_000n;
const UINT64_MAX = (1n << 64n) - 1n;
const QUOTE_TIMEOUT_MS = 12_000;
// CoinGecko marks exchange tickers stale itself; this additional ceiling rejects
// a feed that has stopped advancing while allowing its normal few-minute cache.
const QUOTE_MAX_AGE_MS = 600_000;

export const KUCOIN_MARKET_URL =
  "https://api.coingecko.com/api/v3/exchanges/kucoin/tickers?coin_ids=ethereum%2Cmonero&include_exchange_logo=false&page=1&depth=false";

interface MarketTicker {
  base?: unknown;
  target?: unknown;
  last?: unknown;
  last_fetch_at?: unknown;
  is_anomaly?: unknown;
  is_stale?: unknown;
  market?: { identifier?: unknown };
}

interface MarketResponse {
  name?: unknown;
  tickers?: unknown;
}

export interface KucoinQuote {
  ethUsdt: bigint;
  xmrUsdt: bigint;
  marketTimestamp: number;
  observedAt: number;
}

function parseMarketPrice(value: unknown, symbol: string): bigint {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new Error(`KuCoin ${symbol} price is unavailable.`);
  }
  const normalized = value.toString();
  const match = /^(\d+)(?:\.(\d+))?$/.exec(normalized);
  if (!match) throw new Error(`KuCoin ${symbol} price has an unsupported format.`);
  const whole = match[1] ?? "0";
  const fraction = (match[2] ?? "").slice(0, PRICE_DECIMALS).padEnd(PRICE_DECIMALS, "0");
  const parsed = BigInt(whole) * PRICE_SCALE + BigInt(fraction || "0");
  if (parsed === 0n) throw new Error(`KuCoin ${symbol} price is unavailable.`);
  return parsed;
}

function selectTicker(tickers: MarketTicker[], base: "ETH" | "XMR", now: number) {
  const ticker = tickers.find(
    (candidate) =>
      candidate.base === base &&
      candidate.target === "USDT" &&
      candidate.market?.identifier === "kucoin",
  );
  if (!ticker || ticker.is_stale === true || ticker.is_anomaly === true) {
    throw new Error(`A current KuCoin ${base}/USDT market price is unavailable.`);
  }
  if (typeof ticker.last_fetch_at !== "string") {
    throw new Error(`KuCoin ${base}/USDT price omitted its timestamp.`);
  }
  const timestamp = Date.parse(ticker.last_fetch_at);
  if (!Number.isFinite(timestamp) || timestamp > now + 30_000 || now - timestamp > QUOTE_MAX_AGE_MS) {
    throw new Error(`KuCoin ${base}/USDT price is stale.`);
  }
  return { price: parseMarketPrice(ticker.last, `${base}/USDT`), timestamp };
}

/** Read KuCoin-market tickers through CoinGecko's browser-CORS endpoint. */
export async function observeKucoinQuote(): Promise<KucoinQuote> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), QUOTE_TIMEOUT_MS);
  try {
    const response = await fetch(KUCOIN_MARKET_URL, {
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`KuCoin quote request returned HTTP ${response.status}.`);
    const payload = (await response.json()) as MarketResponse;
    if (payload.name !== "KuCoin" || !Array.isArray(payload.tickers)) {
      throw new Error("KuCoin quote response is malformed.");
    }
    const now = Date.now();
    const tickers = payload.tickers as MarketTicker[];
    const eth = selectTicker(tickers, "ETH", now);
    const xmr = selectTicker(tickers, "XMR", now);
    return {
      ethUsdt: eth.price,
      xmrUsdt: xmr.price,
      marketTimestamp: Math.min(eth.timestamp, xmr.timestamp),
      observedAt: now,
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error("KuCoin market request timed out.");
    }
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
}

export function quoteIsFresh(quote: KucoinQuote): boolean {
  const now = Date.now();
  return now - quote.observedAt <= QUOTE_MAX_AGE_MS && now - quote.marketTimestamp <= QUOTE_MAX_AGE_MS;
}

export function calculateMinimumXmr(
  ethWei: bigint,
  quote: Pick<KucoinQuote, "ethUsdt" | "xmrUsdt">,
  slippageBps: number,
): bigint {
  if (ethWei <= 0n) throw new Error("ETH amount must be greater than zero.");
  if (!Number.isInteger(slippageBps) || slippageBps < 0 || slippageBps >= 10_000) {
    throw new Error("Slippage must be between 0% and 100%.");
  }
  if (quote.ethUsdt <= 0n || quote.xmrUsdt <= 0n) throw new Error("Market prices must be positive.");
  const amount =
    (ethWei * quote.ethUsdt * XMR_ATOMIC_SCALE * BigInt(10_000 - slippageBps)) /
    (ETH_WEI_SCALE * quote.xmrUsdt * BASIS_POINTS);
  if (amount === 0n) throw new Error("The quoted XMR amount rounds to zero.");
  if (amount > UINT64_MAX) throw new Error("The quoted XMR amount is larger than the contract allows.");
  return amount;
}

export function formatKucoinRate(quote: Pick<KucoinQuote, "ethUsdt" | "xmrUsdt">): string {
  const atomicXmr = (quote.ethUsdt * XMR_ATOMIC_SCALE) / quote.xmrUsdt;
  const decimal = formatUnits(atomicXmr, 12);
  const [whole = "0", fraction = ""] = decimal.split(".");
  const compactFraction = fraction.slice(0, 6).replace(/0+$/, "");
  return compactFraction ? `${whole}.${compactFraction}` : whole;
}

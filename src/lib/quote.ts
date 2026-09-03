import { formatUnits } from "viem";

const PRICE_DECIMALS = 8;
const PRICE_SCALE = 10n ** BigInt(PRICE_DECIMALS);
const XMR_ATOMIC_SCALE = 1_000_000_000_000n;
const ETH_WEI_SCALE = 1_000_000_000_000_000_000n;
const BASIS_POINTS = 10_000n;
const UINT64_MAX = (1n << 64n) - 1n;
const QUOTE_TIMEOUT_MS = 12_000;
const QUOTE_MAX_AGE_MS = 120_000;
const PREVIEW_DISCOUNT_BPS = 100;

export const KUCOIN_ETH_MARKET_PATH = "/api/kucoin/eth-usdt";
export const KUCOIN_XMR_MARKET_PATH = "/api/kucoin/xmr-usdt";

interface KucoinTickerResponse {
  code?: unknown;
  data?: {
    time?: unknown;
    price?: unknown;
  };
}

export interface KucoinQuote {
  ethUsdt: bigint;
  xmrUsdt: bigint;
  marketTimestamp: number;
  observedAt: number;
}

function parseMarketPrice(value: unknown, symbol: string): bigint {
  if (typeof value !== "string") throw new Error(`KuCoin ${symbol} price is unavailable.`);
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value);
  if (!match) throw new Error(`KuCoin ${symbol} price has an unsupported format.`);
  const whole = match[1] ?? "0";
  const fraction = (match[2] ?? "").slice(0, PRICE_DECIMALS).padEnd(PRICE_DECIMALS, "0");
  const parsed = BigInt(whole) * PRICE_SCALE + BigInt(fraction || "0");
  if (parsed === 0n) throw new Error(`KuCoin ${symbol} price is unavailable.`);
  return parsed;
}

async function readTicker(
  path: string,
  symbol: "ETH/USDT" | "XMR/USDT",
  signal: AbortSignal,
): Promise<{ price: bigint; timestamp: number }> {
  const response = await fetch(path, { cache: "no-store", signal });
  if (!response.ok) throw new Error(`KuCoin ${symbol} request returned HTTP ${response.status}.`);
  const payload = (await response.json()) as KucoinTickerResponse;
  const timestamp = payload.data?.time;
  if (
    payload.code !== "200000" ||
    typeof timestamp !== "number" ||
    !Number.isSafeInteger(timestamp)
  ) {
    throw new Error(`KuCoin ${symbol} response is malformed.`);
  }
  return { price: parseMarketPrice(payload.data?.price, symbol), timestamp };
}

/** Read the two fixed KuCoin spot tickers through the origin's restricted pass-through routes. */
export async function observeKucoinQuote(): Promise<KucoinQuote> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), QUOTE_TIMEOUT_MS);
  try {
    const [eth, xmr] = await Promise.all([
      readTicker(KUCOIN_ETH_MARKET_PATH, "ETH/USDT", controller.signal),
      readTicker(KUCOIN_XMR_MARKET_PATH, "XMR/USDT", controller.signal),
    ]);
    const now = Date.now();
    const marketTimestamp = Math.min(eth.timestamp, xmr.timestamp);
    if (marketTimestamp > now + 30_000 || now - marketTimestamp > QUOTE_MAX_AGE_MS) {
      throw new Error("KuCoin market prices are stale.");
    }
    return {
      ethUsdt: eth.price,
      xmrUsdt: xmr.price,
      marketTimestamp,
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

export function calculatePreviewXmr(
  ethWei: bigint,
  quote: Pick<KucoinQuote, "ethUsdt" | "xmrUsdt">,
): bigint {
  if (ethWei <= 0n) throw new Error("ETH amount must be greater than zero.");
  if (quote.ethUsdt <= 0n || quote.xmrUsdt <= 0n) throw new Error("Market prices must be positive.");
  const amount =
    (ethWei * quote.ethUsdt * XMR_ATOMIC_SCALE * BigInt(10_000 - PREVIEW_DISCOUNT_BPS)) /
    (ETH_WEI_SCALE * quote.xmrUsdt * BASIS_POINTS);
  if (amount === 0n) throw new Error("The previewed XMR amount rounds to zero.");
  return amount;
}

export function parseSlippageBps(value: string): number {
  const trimmed = value.trim();
  const normalized = trimmed.startsWith(".") ? `0${trimmed}` : trimmed;
  const match = /^(?:0|[1-9]\d*)(?:\.(\d{1,2}))?$/.exec(normalized);
  if (!match) throw new Error("Slippage must use at most two decimal places.");
  const whole = Number.parseInt(normalized.split(".")[0] ?? "0", 10);
  const fraction = Number.parseInt((match[1] ?? "").padEnd(2, "0") || "0", 10);
  const basisPoints = whole * 100 + fraction;
  if (!Number.isSafeInteger(basisPoints) || basisPoints > 5_000) {
    throw new Error("Slippage must be between 0% and 50%.");
  }
  return basisPoints;
}

export function formatKucoinRate(quote: Pick<KucoinQuote, "ethUsdt" | "xmrUsdt">): string {
  const atomicXmr = (quote.ethUsdt * XMR_ATOMIC_SCALE) / quote.xmrUsdt;
  const decimal = formatUnits(atomicXmr, 12);
  const [whole = "0", fraction = ""] = decimal.split(".");
  const compactFraction = fraction.slice(0, 4).replace(/0+$/, "");
  return compactFraction ? `${whole}.${compactFraction}` : whole;
}

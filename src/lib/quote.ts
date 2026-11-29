import { formatUnits } from "viem";

const PRICE_DECIMALS = 8;
const PRICE_SCALE = 10n ** BigInt(PRICE_DECIMALS);
const XMR_ATOMIC_SCALE = 1_000_000_000_000n;
const ETH_WEI_SCALE = 1_000_000_000_000_000_000n;
const BASIS_POINTS = 10_000n;
const UINT64_MAX = (1n << 64n) - 1n;
const QUOTE_TIMEOUT_MS = 12_000;
const QUOTE_MAX_AGE_MS = 120_000;
const MAXIMUM_FUTURE_SKEW_MS = 30_000;
const PREVIEW_DISCOUNT_BPS = 100;

export const KRAKEN_QUOTE_PATH = "/api/kraken/quote";
// Matches the solver's default per-intent deduction, in piconero; not a protocol fee.
export const FIXED_XMR_DEDUCTION = 3_000_000_000n;
// Temporary per-intent market-value limit before discounts/deduction, in piconero.
export const MAXIMUM_INTENT_XMR = 1_000_000_000_000n;
export const INTENT_LIMIT_MESSAGE = `Swaps are limited to ${formatUnits(MAXIMUM_INTENT_XMR, 12)} XMR at market price during testing. Reduce the ETH amount.`;

interface CachedKrakenQuoteResponse {
  source?: unknown;
  ethUsd?: unknown;
  xmrUsd?: unknown;
  cachedAt?: unknown;
}

export interface KrakenQuote {
  ethUsd: bigint;
  xmrUsd: bigint;
  observedAt: number;
}

function parseMarketPrice(value: unknown, symbol: string): bigint {
  if (typeof value !== "string") throw new Error(`Kraken ${symbol} price is unavailable.`);
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value);
  if (!match) throw new Error(`Kraken ${symbol} price has an unsupported format.`);
  const whole = match[1] ?? "0";
  const fraction = (match[2] ?? "").slice(0, PRICE_DECIMALS).padEnd(PRICE_DECIMALS, "0");
  const parsed = BigInt(whole) * PRICE_SCALE + BigInt(fraction || "0");
  if (parsed === 0n) throw new Error(`Kraken ${symbol} price is unavailable.`);
  return parsed;
}

/** Read the server's latest observation of Kraken's ETH/USD and XMR/USD spot prices. */
export async function observeKrakenQuote(): Promise<KrakenQuote> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), QUOTE_TIMEOUT_MS);
  try {
    const response = await fetch(KRAKEN_QUOTE_PATH, { cache: "no-store", signal: controller.signal });
    if (!response.ok) throw new Error(`Kraken cache request returned HTTP ${response.status}.`);
    const payload = (await response.json()) as CachedKrakenQuoteResponse;
    const now = Date.now();
    if (
      payload.source !== "Kraken" ||
      typeof payload.cachedAt !== "number" ||
      !Number.isSafeInteger(payload.cachedAt)
    ) {
      throw new Error("Kraken cached quote is malformed.");
    }
    if (
      payload.cachedAt > now + MAXIMUM_FUTURE_SKEW_MS ||
      now - payload.cachedAt > QUOTE_MAX_AGE_MS
    ) {
      throw new Error("Kraken cached quote is stale.");
    }
    return {
      ethUsd: parseMarketPrice(payload.ethUsd, "ETH/USD"),
      xmrUsd: parseMarketPrice(payload.xmrUsd, "XMR/USD"),
      observedAt: payload.cachedAt,
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error("Kraken market request timed out.");
    }
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
}

export function quoteIsFresh(quote: KrakenQuote): boolean {
  const now = Date.now();
  return (
    quote.observedAt <= now + MAXIMUM_FUTURE_SKEW_MS &&
    now - quote.observedAt <= QUOTE_MAX_AGE_MS
  );
}

export function calculateMinimumXmr(
  ethWei: bigint,
  quote: Pick<KrakenQuote, "ethUsd" | "xmrUsd">,
  slippageBps: number,
): bigint {
  if (ethWei <= 0n) throw new Error("ETH amount must be greater than zero.");
  if (!Number.isInteger(slippageBps) || slippageBps < 0 || slippageBps >= 10_000) {
    throw new Error("Slippage must be between 0% and 100%.");
  }
  if (quote.ethUsd <= 0n || quote.xmrUsd <= 0n) throw new Error("Market prices must be positive.");
  const amount =
    (ethWei * quote.ethUsd * XMR_ATOMIC_SCALE * BigInt(10_000 - slippageBps)) /
    (ETH_WEI_SCALE * quote.xmrUsd * BASIS_POINTS) - FIXED_XMR_DEDUCTION;
  if (amount <= 0n) {
    throw new Error(`Amount is too small after the ${formatUnits(FIXED_XMR_DEDUCTION, 12)} XMR fixed deduction.`);
  }
  if (amount > UINT64_MAX) throw new Error("The quoted XMR amount is larger than the contract allows.");
  return amount;
}

export function calculatePreviewXmr(
  ethWei: bigint,
  quote: Pick<KrakenQuote, "ethUsd" | "xmrUsd">,
): bigint {
  return calculateMinimumXmr(ethWei, quote, PREVIEW_DISCOUNT_BPS);
}

export function requireIntentWithinLimit(
  ethWei: bigint,
  quote: Pick<KrakenQuote, "ethUsd" | "xmrUsd">,
): void {
  if (ethWei > calculateMaximumIntentEth(quote)) {
    throw new Error(INTENT_LIMIT_MESSAGE);
  }
}

/** Largest principal worth at most 1 XMR before discounts, slippage, or deduction. */
export function calculateMaximumIntentEth(
  quote: Pick<KrakenQuote, "ethUsd" | "xmrUsd">,
): bigint {
  if (quote.ethUsd <= 0n || quote.xmrUsd <= 0n) throw new Error("Market prices must be positive.");
  // Round ETH down so even a fraction of a piconero cannot exceed the market cap.
  return (MAXIMUM_INTENT_XMR * ETH_WEI_SCALE * quote.xmrUsd) / (quote.ethUsd * XMR_ATOMIC_SCALE);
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

export function formatKrakenRate(quote: Pick<KrakenQuote, "ethUsd" | "xmrUsd">): string {
  const atomicXmr = (quote.ethUsd * XMR_ATOMIC_SCALE) / quote.xmrUsd;
  const decimal = formatUnits(atomicXmr, 12);
  const [whole = "0", fraction = ""] = decimal.split(".");
  const compactFraction = fraction.slice(0, 4).replace(/0+$/, "");
  return compactFraction ? `${whole}.${compactFraction}` : whole;
}

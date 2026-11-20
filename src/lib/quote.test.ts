import { afterEach, describe, expect, it, vi } from "vitest";

import {
  calculateMaximumIntentEth,
  calculateMinimumXmr,
  calculatePreviewXmr,
  formatKucoinRate,
  KUCOIN_QUOTE_PATH,
  observeKucoinQuote,
  parseSlippageBps,
  quoteIsFresh,
  requireIntentWithinLimit,
} from "./quote";

function installWindowTimers() {
  vi.stubGlobal("window", {
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
  });
}

function cachedQuote(overrides: Record<string, unknown> = {}) {
  return {
    source: "KuCoin",
    ethUsdt: "2500",
    xmrUsdt: "500",
    marketTimestamp: Date.parse("2026-09-03T14:59:30Z"),
    cachedAt: Date.parse("2026-09-03T14:59:55Z"),
    ...overrides,
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("KuCoin market quotes", () => {
  it("reads one combined cache endpoint and validates its KuCoin response", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-03T15:00:00Z"));
    installWindowTimers();
    const oldLastTrade = Date.parse("2026-09-02T15:00:00Z");
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify(cachedQuote({ marketTimestamp: oldLastTrade })), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const quote = await observeKucoinQuote();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      KUCOIN_QUOTE_PATH,
      expect.objectContaining({ cache: "no-store" }),
    );
    expect(quote.ethUsdt).toBe(250_000_000_000n);
    expect(quote.xmrUsdt).toBe(50_000_000_000n);
    expect(quote.marketTimestamp).toBe(oldLastTrade);
    expect(quoteIsFresh(quote)).toBe(true);
  });

  it("rejects stale or malformed KuCoin responses", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-03T15:00:00Z"));
    installWindowTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify(cachedQuote({ cachedAt: Date.parse("2026-09-03T14:50:00Z") })), {
          status: 200,
        })),
    );

    await expect(observeKucoinQuote()).rejects.toThrow("stale");
  });

  it("deducts 0.003 XMR after the independent preview and minimum percentages", () => {
    const quote = { ethUsdt: 250_000_000_000n, xmrUsdt: 50_000_000_000n };
    expect(calculatePreviewXmr(1_000_000_000_000_000_000n, quote)).toBe(4_947_000_000_000n);
    expect(calculateMinimumXmr(1_000_000_000_000_000_000n, quote, 150)).toBe(4_922_000_000_000n);
    expect(calculateMinimumXmr(500_000_000_000_000_000n, quote, 50)).toBe(2_484_500_000_000n);
    expect(formatKucoinRate(quote)).toBe("5");
    expect(formatKucoinRate({ ethUsdt: 250_000_000_000n, xmrUsdt: 52_000_000_000n })).toBe("4.8076");
  });

  it("makes the default minimum fillable by the estimated bid for a 0.1 XMR market value", () => {
    const quote = { ethUsdt: 250_000_000_000n, xmrUsdt: 50_000_000_000n };
    const principal = 20_000_000_000_000_000n;
    const preview = calculatePreviewXmr(principal, quote);
    const minimum = calculateMinimumXmr(principal, quote, 150);
    expect(preview).toBe(96_000_000_000n);
    expect(minimum).toBe(95_500_000_000n);
    expect(preview).toBeGreaterThan(minimum);
  });

  it("caps the principal at 2 XMR of undiscounted market value, rounding ETH down", () => {
    for (const quote of [
      { ethUsdt: 1n, xmrUsdt: 1n },
      { ethUsdt: 250_000_000_000n, xmrUsdt: 50_000_000_000n },
      { ethUsdt: 271_234_567_891n, xmrUsdt: 43_987_654_321n },
    ]) {
      const maximum = calculateMaximumIntentEth(quote);
      const marketNumerator = maximum * quote.ethUsdt;
      const twoXmrValue = 2n * 10n ** 18n * quote.xmrUsdt;
      expect(marketNumerator).toBeLessThanOrEqual(twoXmrValue);
      expect((maximum + 1n) * quote.ethUsdt).toBeGreaterThan(twoXmrValue);
      expect(() => requireIntentWithinLimit(maximum, quote)).not.toThrow();
      expect(() => requireIntentWithinLimit(maximum + 1n, quote)).toThrow("limited to 2 XMR at market price");
    }
  });

  it("applies the preview discount and selected slippage after the 2 XMR market cap", () => {
    const quote = { ethUsdt: 250_000_000_000n, xmrUsdt: 50_000_000_000n };
    const maximum = calculateMaximumIntentEth(quote);
    expect(maximum).toBe(400_000_000_000_000_000n);
    expect(calculatePreviewXmr(maximum, quote)).toBe(1_977_000_000_000n);
    expect(calculateMinimumXmr(maximum, quote, 150)).toBe(1_967_000_000_000n);
    expect(calculateMinimumXmr(maximum, quote, 0)).toBe(1_997_000_000_000n);
    expect(calculateMinimumXmr(maximum, quote, 5_000)).toBe(997_000_000_000n);
  });

  it.each([0, 50, 100, 150, 225, 5_000])("preserves %i bps slippage without clamping it to the preview", (slippageBps) => {
    const quote = { ethUsdt: 1n, xmrUsdt: 1n };
    expect(calculateMinimumXmr(100_000_000_000_000_000n, quote, slippageBps)).toBe(
      100_000_000_000n * BigInt(10_000 - slippageBps) / 10_000n - 3_000_000_000n,
    );
  });

  it("rejects nonpositive net quotes and preserves piconero precision above the deduction", () => {
    const quote = { ethUsdt: 1n, xmrUsdt: 1n };
    for (const principal of [1n, 2_999_999_999_999_999n, 3_000_000_000_000_000n]) {
      expect(() => calculateMinimumXmr(principal, quote, 0)).toThrow("too small after the 0.003 XMR fixed deduction");
      expect(() => calculatePreviewXmr(principal, quote)).toThrow("too small after the 0.003 XMR fixed deduction");
    }
    expect(() => calculateMinimumXmr(3_000_000_000_999_999n, quote, 0)).toThrow("too small");
    expect(calculateMinimumXmr(3_000_000_001_000_000n, quote, 0)).toBe(1n);
    // The 1% discount can leave no usable preview even if a tighter minimum is positive.
    expect(calculateMinimumXmr(3_030_000_000_000_000n, quote, 0)).toBe(30_000_000n);
    expect(() => calculatePreviewXmr(3_030_000_000_000_000n, quote)).toThrow("too small");
  });

  it("parses custom percentage slippage exactly into basis points", () => {
    expect(parseSlippageBps("1.5")).toBe(150);
    expect(parseSlippageBps(".5")).toBe(50);
    expect(parseSlippageBps("2.25")).toBe(225);
    expect(parseSlippageBps("0")).toBe(0);
    expect(() => parseSlippageBps("1.234")).toThrow("two decimal");
    expect(() => parseSlippageBps("60")).toThrow("between 0% and 50%");
    expect(() => parseSlippageBps("50.01")).toThrow("between 0% and 50%");
  });

  it("rejects calculated XMR minima outside the contract's uint64 range", () => {
    const quote = { ethUsdt: 1n, xmrUsdt: 1n };
    const maximum = (1n << 64n) - 1n;
    const maximumPrincipal = (maximum + 3_000_000_000n) * 1_000_000n;
    expect(calculateMinimumXmr(maximumPrincipal, quote, 0)).toBe(maximum);
    expect(() => calculateMinimumXmr(maximumPrincipal + 1_000_000n, quote, 0)).toThrow("larger than the contract allows");
    expect(() => calculateMinimumXmr(18_446_745n * 10n ** 18n, quote, 0)).toThrow("larger than the contract allows");
  });
});

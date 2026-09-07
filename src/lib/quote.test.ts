import { afterEach, describe, expect, it, vi } from "vitest";

import {
  calculateMinimumXmr,
  calculatePreviewXmr,
  formatKucoinRate,
  KUCOIN_QUOTE_PATH,
  observeKucoinQuote,
  parseSlippageBps,
  quoteIsFresh,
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

  it("separates the fixed 1% preview from the KuCoin-relative minimum", () => {
    const quote = { ethUsdt: 250_000_000_000n, xmrUsdt: 50_000_000_000n };
    expect(calculatePreviewXmr(1_000_000_000_000_000_000n, quote)).toBe(4_950_000_000_000n);
    expect(calculateMinimumXmr(1_000_000_000_000_000_000n, quote, 150)).toBe(4_925_000_000_000n);
    expect(calculateMinimumXmr(500_000_000_000_000_000n, quote, 50)).toBe(2_487_500_000_000n);
    expect(formatKucoinRate(quote)).toBe("5");
    expect(formatKucoinRate({ ethUsdt: 250_000_000_000n, xmrUsdt: 52_000_000_000n })).toBe("4.8076");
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
    expect(() => calculateMinimumXmr(1n, quote, 0)).toThrow("rounds to zero");
    expect(() => calculateMinimumXmr(18_446_745n * 10n ** 18n, quote, 0)).toThrow("larger than the contract allows");
  });
});

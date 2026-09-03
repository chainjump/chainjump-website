import { afterEach, describe, expect, it, vi } from "vitest";

import {
  calculateMinimumXmr,
  formatKucoinRate,
  KUCOIN_MARKET_URL,
  observeKucoinQuote,
  quoteIsFresh,
} from "./quote";

function installWindowTimers() {
  vi.stubGlobal("window", {
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
  });
}

function response(lastFetchAt: string, overrides: Record<string, unknown> = {}) {
  return {
    name: "KuCoin",
    tickers: [
      {
        base: "ETH",
        target: "USDT",
        last: 2_500,
        last_fetch_at: lastFetchAt,
        is_anomaly: false,
        is_stale: false,
        market: { identifier: "kucoin" },
      },
      {
        base: "XMR",
        target: "USDT",
        last: 500,
        last_fetch_at: lastFetchAt,
        is_anomaly: false,
        is_stale: false,
        market: { identifier: "kucoin" },
        ...overrides,
      },
    ],
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("KuCoin market quotes", () => {
  it("reads fresh KuCoin tickers with a browser-safe request", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-03T15:00:00Z"));
    installWindowTimers();
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify(response("2026-09-03T14:59:30Z")), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const quote = await observeKucoinQuote();

    expect(fetchMock).toHaveBeenCalledWith(
      KUCOIN_MARKET_URL,
      expect.objectContaining({ cache: "no-store" }),
    );
    expect(quote.ethUsdt).toBe(250_000_000_000n);
    expect(quote.xmrUsdt).toBe(50_000_000_000n);
    expect(quoteIsFresh(quote)).toBe(true);
  });

  it("rejects stale or anomalous market entries", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-03T15:00:00Z"));
    installWindowTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify(response("2026-09-03T14:59:30Z", { is_anomaly: true })),
          { status: 200 },
        )),
    );

    await expect(observeKucoinQuote()).rejects.toThrow("current KuCoin XMR/USDT");
  });

  it("calculates and floors the minimum after slippage without floating point arithmetic", () => {
    const quote = { ethUsdt: 250_000_000_000n, xmrUsdt: 50_000_000_000n };
    expect(calculateMinimumXmr(1_000_000_000_000_000_000n, quote, 100)).toBe(4_950_000_000_000n);
    expect(calculateMinimumXmr(500_000_000_000_000_000n, quote, 50)).toBe(2_487_500_000_000n);
    expect(formatKucoinRate(quote)).toBe("5");
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  calculateMinimumXmr,
  calculatePreviewXmr,
  formatKucoinRate,
  KUCOIN_ETH_MARKET_PATH,
  KUCOIN_XMR_MARKET_PATH,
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

function ticker(price: string, time = Date.parse("2026-09-03T14:59:30Z")) {
  return { code: "200000", data: { price, time } };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("KuCoin market quotes", () => {
  it("reads both fixed pass-through routes and validates KuCoin responses", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-03T15:00:00Z"));
    installWindowTimers();
    const fetchMock = vi.fn(async (input: string | URL | Request) =>
      new Response(
        JSON.stringify(String(input) === KUCOIN_ETH_MARKET_PATH ? ticker("2500") : ticker("500")),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const quote = await observeKucoinQuote();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenCalledWith(
      KUCOIN_ETH_MARKET_PATH,
      expect.objectContaining({ cache: "no-store" }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      KUCOIN_XMR_MARKET_PATH,
      expect.objectContaining({ cache: "no-store" }),
    );
    expect(quote.ethUsdt).toBe(250_000_000_000n);
    expect(quote.xmrUsdt).toBe(50_000_000_000n);
    expect(quoteIsFresh(quote)).toBe(true);
  });

  it("rejects stale or malformed KuCoin responses", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-03T15:00:00Z"));
    installWindowTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request) =>
        new Response(
          JSON.stringify(
            String(input) === KUCOIN_ETH_MARKET_PATH
              ? ticker("2500", Date.parse("2026-09-03T14:50:00Z"))
              : ticker("500", Date.parse("2026-09-03T14:50:00Z")),
          ),
          { status: 200 },
        )),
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
});

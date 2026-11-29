import assert from "node:assert/strict";
import test from "node:test";

import {
  buildCachedQuote,
  KRAKEN_REQUEST_FAMILY,
  POLL_INTERVAL_MS,
} from "./kraken-quote-cache.mjs";

const NOW = Date.parse("2026-09-03T17:00:00Z");

function tickers() {
  return {
    error: [],
    result: {
      "XMR/USD": { a: ["502"], b: ["498"], c: ["500.00000000", "0.4"] },
      "ETH/USD": { a: ["2502"], b: ["2498"], c: ["2500.10000", "0.1"] },
    },
  };
}

test("writes both USD last-trade prices from the same Kraken response", () => {
  assert.deepEqual(buildCachedQuote(tickers(), NOW), {
    source: "Kraken",
    ethUsd: "2500.10000",
    xmrUsd: "500.00000000",
    cachedAt: NOW,
  });
});

test("rejects exchange errors even when ticker data is present", () => {
  assert.throws(() => buildCachedQuote({ ...tickers(), error: ["EService:Unavailable"] }), /ticker response/);
});

test("requires a positive decimal last-trade price for each named pair", () => {
  for (const pair of ["ETH/USD", "XMR/USD"]) {
    const response = tickers();
    delete response.result[pair];
    assert.throws(() => buildCachedQuote(response), /last-trade price/);
    for (const c of [[], "500", ["bad"], ["0.00000"]]) {
      response.result[pair] = { c };
      assert.throws(() => buildCachedQuote(response), /last-trade price/);
    }
  }
});

test("requeries before 30 seconds and connects to Kraken over IPv4", () => {
  assert.ok(POLL_INTERVAL_MS < 30_000);
  assert.equal(KRAKEN_REQUEST_FAMILY, 4);
});

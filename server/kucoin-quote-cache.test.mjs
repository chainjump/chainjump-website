import assert from "node:assert/strict";
import test from "node:test";

import {
  buildCachedQuote,
  KUCOIN_REQUEST_FAMILY,
  parseTicker,
  POLL_INTERVAL_MS,
} from "./kucoin-quote-cache.mjs";

const NOW = Date.parse("2026-09-03T17:00:00Z");

function ticker(price, timestamp = NOW - 1_000) {
  return { code: "200000", data: { price, time: timestamp } };
}

test("builds one cache record from two fresh KuCoin tickers", () => {
  assert.deepEqual(buildCachedQuote(ticker("2500"), ticker("500", NOW - 2_000), NOW), {
    source: "KuCoin",
    ethUsdt: "2500",
    xmrUsdt: "500",
    marketTimestamp: NOW - 2_000,
    cachedAt: NOW,
  });
});

test("rejects malformed ticker data", () => {
  assert.throws(() => parseTicker(ticker("not-a-price"), "ETH/USDT"), /malformed/);
});

test("accepts an old last-trade timestamp because cache freshness is independent", () => {
  const lastTradeAt = NOW - 24 * 60 * 60 * 1_000;

  assert.deepEqual(parseTicker(ticker("2500", lastTradeAt), "ETH/USDT"), {
    price: "2500",
    timestamp: lastTradeAt,
  });
});

test("requeries before 30 seconds and connects to KuCoin over IPv4", () => {
  assert.ok(POLL_INTERVAL_MS < 30_000);
  assert.equal(KUCOIN_REQUEST_FAMILY, 4);
});

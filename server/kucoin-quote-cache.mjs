#!/usr/bin/env node

import { promises as fs } from "node:fs";
import https from "node:https";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const POLL_INTERVAL_MS = 25_000;
export const RETRY_INTERVAL_MS = 5_000;
export const KUCOIN_REQUEST_FAMILY = 4;

const REQUEST_TIMEOUT_MS = 8_000;
const MAXIMUM_MARKET_AGE_MS = 120_000;
const MAXIMUM_FUTURE_SKEW_MS = 30_000;
const MAXIMUM_RESPONSE_BYTES = 64 * 1024;
const DEFAULT_CACHE_PATH = "/var/cache/chainjump/kucoin-quote.json";
const PRICE_PATTERN = /^(?:0|[1-9]\d*)(?:\.\d+)?$/;

export function parseTicker(payload, symbol, now = Date.now()) {
  const price = payload?.data?.price;
  const timestamp = payload?.data?.time;
  const numericPrice = typeof price === "string" ? Number(price) : Number.NaN;
  if (
    payload?.code !== "200000" ||
    typeof price !== "string" ||
    !PRICE_PATTERN.test(price) ||
    !Number.isFinite(numericPrice) ||
    numericPrice <= 0 ||
    typeof timestamp !== "number" ||
    !Number.isSafeInteger(timestamp)
  ) {
    throw new Error(`KuCoin ${symbol} ticker is malformed.`);
  }
  if (timestamp > now + MAXIMUM_FUTURE_SKEW_MS || now - timestamp > MAXIMUM_MARKET_AGE_MS) {
    throw new Error(`KuCoin ${symbol} ticker is stale.`);
  }
  return { price, timestamp };
}

export function buildCachedQuote(ethPayload, xmrPayload, cachedAt = Date.now()) {
  const eth = parseTicker(ethPayload, "ETH/USDT", cachedAt);
  const xmr = parseTicker(xmrPayload, "XMR/USDT", cachedAt);
  return {
    source: "KuCoin",
    ethUsdt: eth.price,
    xmrUsdt: xmr.price,
    marketTimestamp: Math.min(eth.timestamp, xmr.timestamp),
    cachedAt,
  };
}

export function fetchTicker(symbol) {
  return new Promise((resolve, reject) => {
    const request = https.get(
      {
        hostname: "api.kucoin.com",
        port: 443,
        path: `/api/v1/market/orderbook/level1?symbol=${encodeURIComponent(symbol)}`,
        family: KUCOIN_REQUEST_FAMILY,
        headers: {
          Accept: "application/json",
          "User-Agent": "chainjump-kucoin-cache/1.0",
        },
      },
      (response) => {
        if (response.statusCode !== 200) {
          response.resume();
          reject(new Error(`KuCoin ${symbol} returned HTTP ${response.statusCode ?? "unknown"}.`));
          return;
        }

        response.setEncoding("utf8");
        let body = "";
        response.on("data", (chunk) => {
          body += chunk;
          if (body.length > MAXIMUM_RESPONSE_BYTES) {
            response.destroy(new Error(`KuCoin ${symbol} response is too large.`));
          }
        });
        response.on("error", reject);
        response.on("end", () => {
          try {
            resolve(JSON.parse(body));
          } catch {
            reject(new Error(`KuCoin ${symbol} returned invalid JSON.`));
          }
        });
      },
    );
    request.setTimeout(REQUEST_TIMEOUT_MS, () => {
      request.destroy(new Error(`KuCoin ${symbol} request timed out.`));
    });
    request.on("error", reject);
  });
}

export async function refreshCache(cachePath = DEFAULT_CACHE_PATH) {
  const [ethPayload, xmrPayload] = await Promise.all([
    fetchTicker("ETH-USDT"),
    fetchTicker("XMR-USDT"),
  ]);
  const quote = buildCachedQuote(ethPayload, xmrPayload);
  const temporaryPath = `${cachePath}.${process.pid}.tmp`;
  await fs.mkdir(path.dirname(cachePath), { recursive: true, mode: 0o755 });
  try {
    await fs.writeFile(temporaryPath, `${JSON.stringify(quote)}\n`, { mode: 0o644 });
    await fs.rename(temporaryPath, cachePath);
  } finally {
    await fs.unlink(temporaryPath).catch(() => undefined);
  }
  return quote;
}

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function run() {
  const cachePath = process.env.KUCOIN_CACHE_PATH || DEFAULT_CACHE_PATH;
  let healthy = false;
  let lastError = "";
  for (;;) {
    let nextRefresh = POLL_INTERVAL_MS;
    try {
      const quote = await refreshCache(cachePath);
      if (!healthy) {
        console.log(`KuCoin quote cache ready at ${new Date(quote.cachedAt).toISOString()}.`);
      }
      healthy = true;
      lastError = "";
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown KuCoin cache error.";
      if (message !== lastError) console.error(message);
      healthy = false;
      lastError = message;
      nextRefresh = RETRY_INTERVAL_MS;
    }
    await wait(nextRefresh);
  }
}

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : "";
if (import.meta.url === invokedPath) {
  await run();
}

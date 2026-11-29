#!/usr/bin/env node

import { promises as fs } from "node:fs";
import https from "node:https";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const POLL_INTERVAL_MS = 25_000;
export const RETRY_INTERVAL_MS = 5_000;
export const KRAKEN_REQUEST_FAMILY = 4;

const REQUEST_TIMEOUT_MS = 8_000;
const MAXIMUM_RESPONSE_BYTES = 64 * 1024;
const DEFAULT_CACHE_PATH = "/var/cache/chainjump/kraken-quote.json";
const PRICE_PATTERN = /^(?:0|[1-9]\d*)(?:\.\d+)?$/;

function lastTradePrice(result, pair) {
  const lastTrade = result?.[pair]?.c;
  const price = Array.isArray(lastTrade) ? lastTrade[0] : undefined;
  const numericPrice = typeof price === "string" ? Number(price) : Number.NaN;
  if (
    typeof price !== "string" ||
    !PRICE_PATTERN.test(price) ||
    !Number.isFinite(numericPrice) ||
    numericPrice <= 0
  ) {
    throw new Error(`Kraken ${pair} last-trade price is missing or invalid.`);
  }
  return price;
}

export function buildCachedQuote(payload, cachedAt = Date.now()) {
  if (!Array.isArray(payload?.error) || payload.error.length !== 0) {
    throw new Error("Kraken did not return a successful ticker response.");
  }
  return {
    source: "Kraken",
    ethUsd: lastTradePrice(payload.result, "ETH/USD"),
    xmrUsd: lastTradePrice(payload.result, "XMR/USD"),
    cachedAt,
  };
}

function fetchTickers() {
  return new Promise((resolve, reject) => {
    const request = https.get(
      {
        hostname: "api.kraken.com",
        port: 443,
        path: "/0/public/Ticker?pair=ETHUSD%2CXMRUSD&assetVersion=1",
        family: KRAKEN_REQUEST_FAMILY,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        headers: {
          Accept: "application/json",
          "User-Agent": "chainjump-kraken-cache/1.0",
        },
      },
      (response) => {
        if (response.statusCode !== 200) {
          response.resume();
          reject(new Error(`Kraken ticker request returned HTTP ${response.statusCode ?? "unknown"}.`));
          return;
        }

        const chunks = [];
        let bytes = 0;
        response.on("data", (chunk) => {
          bytes += chunk.length;
          if (bytes > MAXIMUM_RESPONSE_BYTES) {
            response.destroy(new Error("Kraken ticker response is too large."));
            return;
          }
          chunks.push(chunk);
        });
        response.on("error", reject);
        response.on("end", () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
          } catch {
            reject(new Error("Kraken ticker response is invalid JSON."));
          }
        });
      },
    );
    request.on("error", reject);
  });
}

export async function refreshCache(cachePath = DEFAULT_CACHE_PATH) {
  const quote = buildCachedQuote(await fetchTickers());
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
  const cachePath = process.env.KRAKEN_CACHE_PATH || DEFAULT_CACHE_PATH;
  let healthy = false;
  let lastError = "";
  for (;;) {
    let nextRefresh = POLL_INTERVAL_MS;
    try {
      const quote = await refreshCache(cachePath);
      if (!healthy) {
        console.log(`Kraken quote cache ready at ${new Date(quote.cachedAt).toISOString()}.`);
      }
      healthy = true;
      lastError = "";
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown Kraken cache error.";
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

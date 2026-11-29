---
title: "Website and read API"
description: "Frontend responsibilities, event indexing, restricted RPC, cached quotes, transaction tracking, and docs hosting."
sidebar:
  order: 3
---

The React/Vite app prepares `createIntent` and `expire`; the user's wallet signs and submits. Node.js provides restricted reads, a SQLite event index, and a Kraken quote cache. Starlight builds documentation separately.

## Application responsibilities

The browser validates recipients, refreshes Monero/market observations, and computes integer terms before wallet review. Pending operations are stored locally with deployment and sender/nonce context. Matching receipt events establish success; a three-minute timeout leaves **Check again** available.

## HTTP routes

| Route | Interface |
| --- | --- |
| `GET /api/history?user=ADDRESS` | Deployment history; `limit` 1–100 (default 50), optional snapshot cursor |
| `POST /api/rpc` | One allowlisted Ethereum JSON-RPC request; no query parameters, batches, or transaction submission |
| `GET /api/kraken/quote` | Kraken ETH/USD and XMR/USD last-trade prices as decimal strings (`ethUsd`, `xmrUsd`), with `source` and the successful fetch time (`cachedAt`, Unix milliseconds) |
| `GET /api/health` | Uncached index health and last indexed block. The compatibility field `swapsEnabled` mirrors `healthy`. |

A changed history snapshot returns 409; restart pagination. RPC methods cover chain/block/gas information, balances/nonces, transaction/receipt lookup, bounded blocks, and supported contract simulation/estimation. Bodies are limited to **16 KiB**, upstream responses to **4 MiB**, and simulation to **500,000 gas**.

## Reads and indexing

Live RPC reads use no caching, deduplication, batches, or Multicall. The event index and quote cache are intentional separate stores.

The index attests chain ID, runtime, and deployment block, backfills, and polls every **three seconds**. It supports tip replacement and fails closed on deeper reorganizations. Health requires a caught-up index updated within **60 seconds** and a block no older than **120 seconds**. Staleness disables refunds; expiry uses indexed chain time. Selecting **Continue** on the testing notice opens the form for that page visit. The form refreshes the market quote before review and signing.

The index rejects a database bound to a different contract address, runtime or first block. The browser stores pending records under a contract-specific key.

## Capacity limits

| Default limit | Value |
| --- | --- |
| Concurrent RPC requests | 4/client, 16 globally |
| Requests per minute | 120/client, 1,200 globally |
| Nginx request rate | 10/second, burst 20 |
| Daily upstream budget | 500,000 live reads; 100,000 index reads |

Failed attempts and failover consume budget. Private endpoint URLs remain
in the server environment.

## Documentation architecture

Starlight provides Markdown pages, sidebar hierarchy, and local Pagefind search. Shared `src/theme.css` supplies the site appearance. The build generates CSP hashes; Nginx adds header protections. Publish the complete `build/` output, including search and assets. Maintainer procedures are in the repository README.

## Sources

- [chainjump-website · README.md](https://github.com/chainjump/chainjump-website/blob/23a223dc3c9e26213496a2a1e9bd5a11871b8327/README.md)
- [chainjump-website · server/api.mjs](https://github.com/chainjump/chainjump-website/blob/23a223dc3c9e26213496a2a1e9bd5a11871b8327/server/api.mjs)
- [chainjump-website · server/rpc.mjs](https://github.com/chainjump/chainjump-website/blob/23a223dc3c9e26213496a2a1e9bd5a11871b8327/server/rpc.mjs)
- [chainjump-website · server/event-index.mjs](https://github.com/chainjump/chainjump-website/blob/23a223dc3c9e26213496a2a1e9bd5a11871b8327/server/event-index.mjs)
- [chainjump-website · src/lib/transaction-tracker.ts](https://github.com/chainjump/chainjump-website/blob/23a223dc3c9e26213496a2a1e9bd5a11871b8327/src/lib/transaction-tracker.ts)
- [chainjump-website · deploy/nginx/chainjump.conf](https://github.com/chainjump/chainjump-website/blob/23a223dc3c9e26213496a2a1e9bd5a11871b8327/deploy/nginx/chainjump.conf)

- [chainjump-website · src/App.tsx](https://github.com/chainjump/chainjump-website/blob/23a223dc3c9e26213496a2a1e9bd5a11871b8327/src/App.tsx)

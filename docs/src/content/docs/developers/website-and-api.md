---
title: "Website and read API"
description: "Frontend responsibilities, event indexing, restricted RPC, cached quotes, transaction tracking, and docs hosting."
sidebar:
  order: 3
---

The website combines a React/Vite frontend, a small Node.js read API, a persistent Ethereum event index, a market quote cache, and separately built Astro Starlight docs. The user's wallet signs and submits transactions; the backend has no hosted user wallet or trading account.

## Application responsibilities

The browser validates Monero recipient addresses, obtains independent Monero observations, computes integer quote terms, and builds `createIntent` and `expire` calls for the current deployment. It refreshes the review context before asking the wallet to sign.

The transaction tracker stores deployment-bound pending operations locally, records sender/nonce when observed, and reconciles receipts and replacements. It requires matching contract events for success. A three-minute timeout leaves the transaction uncertain and eligible for **Check again**, not automatically failed.

Balance and history refreshes are separate. The balance refreshes on relevant account/form/review/transaction events rather than on a periodic history timer. History polling runs while History is open or activity is tracked; focus can trigger a refresh.

## HTTP routes

| Route | Purpose and limits |
| --- | --- |
| `GET /api/history?user=ADDRESS` | Deployment event history for an Ethereum address; optional `limit` 1–100, default 50, and snapshot cursor. |
| `POST /api/rpc` | Restricted single-request Ethereum JSON-RPC gateway; no query parameters, batch requests, or raw-transaction submission. |
| `GET /api/kucoin/quote` | Intentionally cached combined ETH/USDT and XMR/USDT quote. |
| `GET /api/health` | Loopback backend health check; not a public Nginx API route. |

History cursors bind to the indexed snapshot. A changed snapshot can produce HTTP 409; the client restarts pagination instead of combining incompatible pages.

The RPC allowlist covers chain/block/gas information, balances and nonces, transaction/receipt lookup, bounded block retrieval, and contract-scoped simulation/estimation. It is not a general-purpose Ethereum endpoint. Request bodies are limited to 16 KiB and upstream RPC responses to 4 MiB. Simulation is restricted to the supported contract operations and capped at 500,000 gas.

## Fresh reads and index storage

Accepted live RPC reads are **not cached or deduplicated**. Identical requests each issue an upstream read. JSON-RPC batches and Multicall are disabled on this path, client transport caches/deduplication are disabled, API responses use `Cache-Control: no-store`, and Nginx proxy caching is off.

The SQLite event index and KuCoin cache are separate intentional stores. The index attests provider chain ID, runtime, and deployment block, then backfills events from the deployment and polls every three seconds by default. Its supported stability model permits a tip replacement; deeper unsupported reorganizations fail closed. It does not claim Ethereum consensus finality.

Backend health requires an initialized, caught-up, nonstale index, index update age no greater than 60 seconds, and indexed block age no greater than 120 seconds. A stale index disables refund actions. Expiry eligibility uses indexed Ethereum time, not an untrusted browser countdown.

## Capacity and abuse limits

Default RPC admission permits four concurrent requests per client and 16 globally, with weighted minute budgets of 240/client and 1,200/global. Expensive simulation or block-body requests carry greater weight. Nginx additionally limits requests to 10/second with burst 20.

Persistent default daily upstream budgets are 500,000 live reads and 100,000 index reads. Failed attempts and provider failover consume the appropriate budget. These are deployment defaults, not a public service-level commitment.

Only the server environment knows private upstream endpoint URLs. Nginx connects to the loopback service; do not put RPC credentials in frontend variables, source, or error output.

## Documentation architecture

Astro Starlight supplies hierarchical navigation, heading links, static content, and local Pagefind search. The app and docs share fonts, colors, and logo styles through `src/theme.css`. Content is Markdown under `docs/src/content/docs/`, with ordered sidebar groups in `docs/astro.config.mjs`.

A shared authorship component, included by the title and hero layouts, adds **AI-generated** attribution to the generated articles and the 404. The human-provided [IMPORTANT page](/solvers/important/) directly under Solver operators and the top-level [Bug bounty placeholder](/bug-bounty/) are labeled **Human-generated**. The introduction has no attribution, body content, or previous/next links; its visible article contains only **Coming soon**. Generated content validation enforces these attribution rules.

The build generates CSP hashes; a small integration covers Starlight's inline scripts and places the policy before scripts execute. Nginx adds framing/form restrictions. Search runs locally through same-origin fetches and WebAssembly. Publish the complete docs output, not just HTML.

## Sources

- [chainjump-website · README.md](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/README.md)
- [chainjump-website · server/api.mjs](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/server/api.mjs)
- [chainjump-website · server/rpc.mjs](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/server/rpc.mjs)
- [chainjump-website · server/event-index.mjs](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/server/event-index.mjs)
- [chainjump-website · src/lib/transaction-tracker.ts](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/src/lib/transaction-tracker.ts)
- [chainjump-website · deploy/nginx/chainjump.conf](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/deploy/nginx/chainjump.conf)

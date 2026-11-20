---
title: "Quotes and settings"
description: "How the website calculates amounts, selects Monero observations, and sets immutable intent terms."
sidebar:
  order: 3
---

The website estimates a quote and prepares the exact terms enforced by the contract. A solver decides whether those terms are worth bidding on.

## Estimated amount and minimum amount

KuCoin ETH/USDT and XMR/USDT prices provide the market conversion. Calculations floor to integer piconero:

```text
estimated XMR = floor(market XMR × 0.99) − 0.003 XMR
minimum XMR   = floor(market XMR × (1 − slippage)) − 0.003 XMR
```

The default slippage is **1.5%**; custom values accept up to two decimal places within **0–50%**. For a market value of **0.1 XMR**, the estimate is **0.096 XMR** and the default minimum **0.0955 XMR**. The form displays up to four decimal places and submits the full minimum in piconero. The website ceiling is **2 XMR** of undiscounted market value; price changes are rechecked before review and signing.

The fixed deduction is part of the website’s estimate. The contract charges no protocol fee. Solvers choose their own [pricing](/solvers/operations/pricing-and-admission/). Nonpositive amounts and values above `uint64` piconero cannot be submitted. Quotes must have observations no older than 120 seconds; stale data blocks review. A displayed quote does not reserve solver liquidity.

## Payment height and difficulty

The website requires at least three healthy synchronized mainnet daemons out of five configured nodes. Observations expire after 60 seconds. It rejects a tip spread above three blocks or a highest difficulty more than 10% above the lowest.

- **Minimum height:** highest observed mined block height plus one. Monero RPC's reported `height` already denotes that next height.
- **Difficulty:** highest observed network difficulty multiplied by **1×, 2×, or 4×**.

The submitted values remain fixed. Higher difficulty increases the expected work for fabricated commitments and can require honest solvers to wait longer for qualifying miners' work; see [security](/security/trust-model/).

## Settlement window

Choose **2, 6, 12, or 24 hours**, defaulting to 24. The contract accepts 3,600–86,400 seconds; the example solver requires at least two hours.

The deadline is the creation block timestamp plus **61 seconds plus the window**. Settlement must complete before it.

## Sources

- [chainjump-website · src/lib/quote.ts](https://github.com/chainjump/chainjump-website/blob/c2357f57f1e6e8f5bfa051fa6149aa6959e0f86f/src/lib/quote.ts)
- [chainjump-website · src/lib/monero-network.ts](https://github.com/chainjump/chainjump-website/blob/c2357f57f1e6e8f5bfa051fa6149aa6959e0f86f/src/lib/monero-network.ts)
- [chainjump-website · src/components/IntentForm.tsx](https://github.com/chainjump/chainjump-website/blob/c2357f57f1e6e8f5bfa051fa6149aa6959e0f86f/src/components/IntentForm.tsx)
- [chainjump-website · server/kucoin-quote-cache.mjs](https://github.com/chainjump/chainjump-website/blob/c2357f57f1e6e8f5bfa051fa6149aa6959e0f86f/server/kucoin-quote-cache.mjs)
- [chainjump-solver · src/pricing.rs](https://github.com/chainjump/chainjump-solver/blob/46a5e1f9b154494a62f5d8f767b1631a41686ad9/src/pricing.rs)
- [chainjump-website · src/lib/amounts.ts](https://github.com/chainjump/chainjump-website/blob/c2357f57f1e6e8f5bfa051fa6149aa6959e0f86f/src/lib/amounts.ts)

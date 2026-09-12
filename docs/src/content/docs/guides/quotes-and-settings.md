---
title: "Quotes and settings"
description: "How the website calculates amounts, selects Monero observations, and sets immutable intent terms."
sidebar:
  order: 2
---

The website proposes terms; the contract enforces the exact values you submit. Website defaults and solver admission rules can change independently of the immutable contract.

## Estimated amount and minimum amount

The application uses KuCoin ETH/USDT and XMR/USDT tickers to estimate the ETH principal's XMR market value. Calculations use integer piconero, with one final floor before the fixed deduction:

```text
estimated XMR = floor(market XMR × 0.99) − 0.003 XMR
minimum XMR   = floor(market XMR × (1 − slippage)) − 0.003 XMR
```

The estimate always uses the 1% multiplier reduction. The minimum independently uses your selected slippage, defaulting to 1.5%. The **0.003 XMR deduction is a pricing assumption matching the example solver configuration, not a protocol fee**. A solver can price differently, and no solver is obliged to bid.

For an illustrative market value of exactly **0.1 XMR**, the estimate is **0.096 XMR** and the default minimum is **0.0955 XMR**. These are arithmetic examples, not current market prices.

Presets are 0.5%, 1%, 1.5%, and 2%. Custom slippage accepts up to two decimal places within 0–50%. A setting below 1.5% produces a warning; a minimum above the estimated bid also produces a warning. The application does not silently widen your choice. Nonpositive net amounts or amounts outside `uint64` piconero block review.

The server refreshes the combined quote every 25 seconds; the browser polls it every 30 seconds while the swap form is active. The cache observation must be at most 120 seconds old and no more than 30 seconds in the future. A last-trade timestamp can be older on a quiet market. The [solver's weighted two-exchange pricing](/solvers/operations/pricing-and-admission/) differs from this single-exchange preview.

## Payment height and difficulty

The browser observes five configured Monero daemons and requires at least three healthy responses. Accepted observations must report synchronized, non-bootstrap mainnet state. The observation is valid for 60 seconds.

The form rejects a healthy-node tip spread above three blocks or a highest difficulty more than 10% above the lowest. Monero's RPC height is the next block height, so the application converts it to the current tip before comparing nodes.

The intent uses:

- `minPaymentHeight`: highest observed tip height plus one.
- `randomxDifficulty`: highest observed network difficulty multiplied by the selected **1×, 2×, or 4×** setting.

These become fixed intent values. They do not track later network difficulty. The contract does not consult these daemons. Higher difficulty requires more expected RandomX search work for a fabricated commitment; an honest solver can wait for an existing block that meets that threshold. The multiplier expresses a work target rather than a number of confirmations.

## Settlement window

The website offers **2, 6, 12, or 24 hours**, defaulting to 24. The deployed contract accepts any whole-second window from **3,600 through 86,400 seconds**; the website starts at two hours to align with the example solver's minimum.

The window starts at the **auction end**, not at wallet submission. The absolute deadline is the creation block timestamp plus 61 seconds plus the chosen window. Settlement is forbidden at or after that deadline. Eligibility for expiry depends on Ethereum block time, not a browser countdown.

## Sources

- [chainjump-website · src/lib/quote.ts](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/src/lib/quote.ts)
- [chainjump-website · src/lib/monero-network.ts](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/src/lib/monero-network.ts)
- [chainjump-website · src/components/IntentForm.tsx](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/src/components/IntentForm.tsx)
- [chainjump-website · server/kucoin-quote-cache.mjs](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/server/kucoin-quote-cache.mjs)
- [chainjump-solver · src/pricing.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/pricing.rs)

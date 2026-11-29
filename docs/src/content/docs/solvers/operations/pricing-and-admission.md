---
title: "Pricing and admission"
description: "Weighted market pricing, risk limits, timing reserves, and bounded concurrent bidding."
sidebar:
  order: 1
---

The solver bids only when pricing, payment preparation, funds, infrastructure, and deadline checks pass.

## Pricing

```text
USDT ratio = Binance ETH/USDT best bid ÷ Bitfinex XMR/USDT best ask
USD ratio  = Kraken ETH/USD best bid ÷ Kraken XMR/USD best ask
R          = (USDT ratio + USD ratio) ÷ 2
bid = floor(principal × R × multiplier) − fixed XMR subtraction
```

Ratios use checked rational arithmetic with eight-decimal market-price precision. Floor once into piconero before subtracting. The example uses **0.99** and **0.003 XMR**; these are operator terms, not protocol fees.

The website uses Kraken last-trade prices for its preview and the user's minimum. The solver uses the current best bids and asks and gives each ratio **50%** weight. Their difference may be at most **2% of the lower ratio**. Exactly 2% passes. A minute with no trades can still supply a valid bid or ask.

If either ratio is unavailable or the difference exceeds 2%, new bids pause until both ratios pass again. The solver continues processing signed bids. Binance and Bitfinex ticker timestamps may be at most **60 seconds** old or **30 seconds** ahead. The solver also checks the age of its combined quote before committing a bid.

## Admission and reserves

Before bidding, the solver validates guest-compatible recipients, rejects its own account-0 primary address, prepares an actual payment, and checks:

- XMR/bond caps, independent wallet inputs, and fee reserves.
- ETH for the bond and reserved bid/settlement gas.
- Up to three maximum-cost proof requests per outstanding obligation, plus requester cushion.
- Provider health, storage, concurrency, and timing.

The solver checks the SP1 gateway for a registered, unfrozen verifier before it persists a signed bid and again before broadcasting it.

The optional estimated ETH profitability gate is disabled in the example. Mandatory caps remain enforced.

## Timing and qualification probability

The example minimum window is **7,200 seconds**. Its reserve is:

```text
120 award + 3 × 120 propagation + 1,860 proving
+ 4 × 120 EVM submissions + 600 margin = 3,420 seconds
```

For window `W`, modeled candidate blocks are:

```text
n = min(65, 1 + floor((W − reserve) / 120))
q = 1 − (1 − networkDifficulty / requiredDifficulty)^n
```

The probability equation applies when required difficulty exceeds network difficulty. At 7,200 seconds, **32 candidates** and 5× difficulty give **999,207 ppm**, above the example minimum 999,000 ppm. This uses a modeled 120-second interval, not guaranteed block arrival.

## Scheduling

The example allows **four concurrent swaps**, with a hard cap of 16. Committed obligations take priority by deadline. Discovery orders by creation block, then larger principal, then log order.

Payment reservation, nonce allocation, signing, persistence, and initial broadcast serialize. A durable broadcast acknowledgement allows the next bid to proceed while receipt tracking continues; it does not authorize payment. Once a bid is signed, changing profitability does not release the obligation.

## Sources

- [chainjump-solver · src/pricing.rs](https://github.com/chainjump/chainjump-solver/blob/9371e74ffcd9f387ec0f19c655a4b66cfa88e531/src/pricing.rs)
- [chainjump-solver · src/preflight.rs](https://github.com/chainjump/chainjump-solver/blob/9371e74ffcd9f387ec0f19c655a4b66cfa88e531/src/preflight.rs)
- [chainjump-solver · src/config.rs](https://github.com/chainjump/chainjump-solver/blob/9371e74ffcd9f387ec0f19c655a4b66cfa88e531/src/config.rs)
- [chainjump-solver · src/admission.rs](https://github.com/chainjump/chainjump-solver/blob/9371e74ffcd9f387ec0f19c655a4b66cfa88e531/src/admission.rs)
- [chainjump-solver · src/runner.rs](https://github.com/chainjump/chainjump-solver/blob/9371e74ffcd9f387ec0f19c655a4b66cfa88e531/src/runner.rs)
- [chainjump-solver · docs/BID_PIPELINING.md](https://github.com/chainjump/chainjump-solver/blob/9371e74ffcd9f387ec0f19c655a4b66cfa88e531/docs/BID_PIPELINING.md)
- [chainjump-solver · src/workflow.rs](https://github.com/chainjump/chainjump-solver/blob/9371e74ffcd9f387ec0f19c655a4b66cfa88e531/src/workflow.rs)

---
title: "Pricing and admission"
description: "How the solver compares market rates, calculates XMR bids, and checks funds and deadlines."
sidebar:
  order: 1
---

The solver bids only when pricing, payment preparation, funds, infrastructure, and deadline checks pass.

## Pricing

```text
USDT ratio = Binance ETH/USDT best bid ÷ Bitfinex XMR/USDT best ask
USD ratio  = Kraken ETH/USD best bid ÷ Kraken XMR/USD best ask
R          = min(USDT ratio, USD ratio)
bid = floor(principal × R × multiplier) − fixed XMR subtraction
```

The solver uses the **lower XMR-per-ETH rate** from the two markets. It compares the ratios without rounding, using market prices with up to eight decimal places. With the example settings it multiplies the principal by that rate and **0.99**, rounds down once to whole piconero, then subtracts **0.003 XMR**.

Both rates must be available. The [`pricing.maximum_divergence_percent` setting](/solvers/setup/configuration/#pricing) limits the difference as a percentage of the lower rate. The default allows a gap of up to and including **8%**. If either rate is unavailable or the gap exceeds the limit, the solver pauses new bids and continues processing signed bids. The pricing check passes again automatically once both rates are available and within the limit.

The website uses Kraken last-trade prices for its preview and the user's minimum. The solver uses the current best bids and asks, which can remain valid during a minute with no trades. Binance and Bitfinex ticker timestamps may be at most **60 seconds** old or **30 seconds** ahead. The solver also checks the age of its quote before committing a bid.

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

- [chainjump-solver · src/pricing.rs](https://github.com/chainjump/chainjump-solver/blob/49542033274110bbb7086557ef820d3cf86b9741/src/pricing.rs)
- [chainjump-solver · src/preflight.rs](https://github.com/chainjump/chainjump-solver/blob/49542033274110bbb7086557ef820d3cf86b9741/src/preflight.rs)
- [chainjump-solver · src/config.rs](https://github.com/chainjump/chainjump-solver/blob/49542033274110bbb7086557ef820d3cf86b9741/src/config.rs)
- [chainjump-solver · src/admission.rs](https://github.com/chainjump/chainjump-solver/blob/49542033274110bbb7086557ef820d3cf86b9741/src/admission.rs)
- [chainjump-solver · src/runner.rs](https://github.com/chainjump/chainjump-solver/blob/49542033274110bbb7086557ef820d3cf86b9741/src/runner.rs)
- [chainjump-solver · docs/BID_PIPELINING.md](https://github.com/chainjump/chainjump-solver/blob/49542033274110bbb7086557ef820d3cf86b9741/docs/BID_PIPELINING.md)
- [chainjump-solver · src/workflow.rs](https://github.com/chainjump/chainjump-solver/blob/49542033274110bbb7086557ef820d3cf86b9741/src/workflow.rs)

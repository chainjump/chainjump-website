---
title: "Pricing and admission"
description: "Weighted market pricing, risk limits, timing reserves, and bounded concurrent bidding."
sidebar:
  order: 1
---

The solver bids only when pricing, payment preparation, funds, infrastructure, and deadline checks pass.

## Pricing

```text
R_K = KuCoin ETH/USDT bid ÷ KuCoin XMR/USDT ask
R_R = Kraken ETH/USD bid ÷ Kraken XMR/USD ask
R   = (4 × R_K + R_R) ÷ 5
bid = floor(principal × R × multiplier) − fixed XMR subtraction
```

Ratios use checked rational arithmetic with eight-decimal market-price precision. Floor once into piconero before subtracting. The example uses **0.99** and **0.003 XMR**; these are operator terms, not protocol fees.

Prices and exchange ratios must remain within **10%** of a one-hour TWAP from 60 completed minute candles. Current exchange ratios must differ by at most **2%** of the lower. Tickers and quotes expire after **60 seconds**; future ticker skew is limited to **30 seconds**.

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

- [chainjump-solver · src/pricing.rs](https://github.com/chainjump/chainjump-solver/blob/46a5e1f9b154494a62f5d8f767b1631a41686ad9/src/pricing.rs)
- [chainjump-solver · src/preflight.rs](https://github.com/chainjump/chainjump-solver/blob/46a5e1f9b154494a62f5d8f767b1631a41686ad9/src/preflight.rs)
- [chainjump-solver · src/config.rs](https://github.com/chainjump/chainjump-solver/blob/46a5e1f9b154494a62f5d8f767b1631a41686ad9/src/config.rs)
- [chainjump-solver · src/admission.rs](https://github.com/chainjump/chainjump-solver/blob/46a5e1f9b154494a62f5d8f767b1631a41686ad9/src/admission.rs)
- [chainjump-solver · src/runner.rs](https://github.com/chainjump/chainjump-solver/blob/46a5e1f9b154494a62f5d8f767b1631a41686ad9/src/runner.rs)
- [chainjump-solver · docs/BID_PIPELINING.md](https://github.com/chainjump/chainjump-solver/blob/46a5e1f9b154494a62f5d8f767b1631a41686ad9/docs/BID_PIPELINING.md)
- [chainjump-solver · src/workflow.rs](https://github.com/chainjump/chainjump-solver/blob/46a5e1f9b154494a62f5d8f767b1631a41686ad9/src/workflow.rs)

---
title: "Pricing and admission"
description: "Weighted market pricing, risk limits, timing reserves, and bounded concurrent bidding."
sidebar:
  order: 1
---

Contract validity does not imply that a solver should bid. The implementation checks supported recipient semantics, payment preparation, market freshness, timing, infrastructure, liquidity, proof budget, and concurrency before committing.

## Pricing

The solver obtains an ETH/XMR ratio from two independent market pairs:

```text
R_K = KuCoin ETH/USDT bid ÷ KuCoin XMR/USDT ask
R_R = Kraken ETH/USD bid ÷ Kraken XMR/USD ask
R   = (4 × R_K + R_R) ÷ 5
bid = floor(principal × R × multiplier) − fixed XMR subtraction
```

The weights combine ETH/XMR ratios, not USD and USDT prices directly. Arithmetic uses checked rational values and eight-decimal market-price precision, with a single final floor into piconero before the deduction.

The checked-in example uses multiplier **0.99** and subtraction **0.003 XMR**. These are operator pricing terms, not protocol fees. The website's KuCoin-only estimate may differ.

Each market leg and exchange ratio is checked against a one-hour TWAP from 60 completed one-minute candles, with at most 10% deviation. The two current exchange ratios must be within 2% of the lower ratio; exactly 2% is accepted. Tickers must be within 60 seconds of observation and at most 30 seconds in the future. Quotes expire after 60 seconds. A failed refresh does not authorize reuse of a stale quote.

## Admission and reserves

The solver verifies the recipient against the exact guest rules before bidding. Wallet RPC address validation alone is insufficient. It also rejects its own account-0 primary recipient.

Admission enforces configured XMR and bond caps, available ETH for bond plus reserved bid/settlement gas, spendable XMR plus fee reserve, independent wallet inputs, concurrency, storage capacity, provider health, and aggregate proof-request funding. Each swap that can still need a proof reserves up to three maximum-cost requests plus the separate requester cushion.

The optional ETH profitability gate is **disabled in the example**. Enabling it uses configured proof/gas cost estimates and minimum profit. All mandatory caps and reserves still apply when it is disabled. No estimate guarantees realized profit.

## Timing and qualification probability

The example requires at least a 7,200-second settlement window. Reserved time is:

```text
award receipt budget                   120 seconds
Monero propagation: 3 × 120            360 seconds
one concurrent proof path            1,860 seconds
serialized EVM: 4 slots × 120           480 seconds
safety margin                          600 seconds
TOTAL                                3,420 seconds
```

For window `W`, the model allows `n = min(65, 1 + floor((W − reserve) / 120))` candidate work blocks. The 120-second block interval is a model assumption, not a delivery promise.

If required difficulty exceeds observed network difficulty, the probability model is:

```text
q = 1 − (1 − networkDifficulty / requiredDifficulty)^n
```

The implementation uses exact integer arithmetic and floors the result into parts per million. At a 7,200-second window, the example leaves 32 candidates. With required difficulty five times network difficulty, the modeled probability is **999,207 ppm (99.9207%)**, above the example minimum of 999,000 ppm. It is not a liveness guarantee or a security proof.

## Scheduling and bid commitment

The example allows four concurrent swaps; the hard cap is 16. Obligations take priority, ordered by deadlines. Fresh discovery prioritizes earlier creation blocks, then larger principals within a block, with log order as the tie-breaker.

A candidate's payment is prepared and reserved before a bid is signed. Fresh bids serialize wallet reservation, nonce allocation, signing, durable recording, and initial private broadcast. Once broadcast acknowledgement is durable, another bid can use the next nonce while receipt tracking continues. That acknowledgement authorizes neither award nor Monero relay.

Undersized candidates remain rejected for that auction; transient failures use a polling cooldown. Losing market attractiveness after a durable bid does not authorize abandoning the obligation. See [payments](/solvers/operations/payments-and-inventory/) and [recovery](/solvers/operations/recovery/).

## Sources

- [chainjump-solver · src/pricing.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/pricing.rs)
- [chainjump-solver · src/preflight.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/preflight.rs)
- [chainjump-solver · src/config.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/config.rs)
- [chainjump-solver · src/admission.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/admission.rs)
- [chainjump-solver · src/runner.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/runner.rs)
- [chainjump-solver · docs/BID_PIPELINING.md](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/docs/BID_PIPELINING.md)

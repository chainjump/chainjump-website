---
title: "Bonds, pricing, and work"
description: "What the bond incentivizes, how ETH flows, and why a work threshold is not an aggregate value guarantee."
sidebar:
  order: 3
---

The principal is the user's native ETH offer. Solvers compete on the XMR delivered, and the best bidder escrows an additional ETH bond. There is no explicit protocol fee in the contract; gas, Monero transaction fees, and proving costs are separate expenses.

## ETH accounting

For principal `P`, the deployed bond is `B = floor(P × 500 / 10,000)`, or 5% rounded down to whole wei. A very small principal can produce a zero-wei bond even though `BOND_BPS` is positive. The contract does not impose an economic minimum principal.

| Outcome | Original user receives | Winning solver receives |
| --- | --- | --- |
| Successful settlement | The intended XMR output under the proof's security assumptions | `P + B` ETH |
| No bids, followed by expiry | `P` ETH | Nothing |
| Winner defaults, followed by expiry | `P + B` ETH | Nothing from the escrow |
| Solver is outbid | No immediate user payout | Old solver's `B` is attempted as a bounded-gas refund |

The successful solver gets its own bond back; the bond is not an additional profit. An outbid refund that fails is permanently inaccessible in this implementation. Smart-contract recipients can also block their own final payout by rejecting ETH, because settlement and expiry revert in full on transfer failure.

## Solver incentives

A solver's economic return depends on the ETH principal, the cost of acquiring and transferring the promised XMR, proof charges, Ethereum gas, inventory lockup, and failure risk. The example solver uses a weighted exchange price, multiplier, and fixed deduction; none is enforced by the contract.

Measured immediately before choosing whether to perform, let `C` denote the remaining XMR and execution costs in ETH. Relative to the pre-bid balance, successful performance returns approximately `P − C`, while default loses `B`. Performance is preferable when `B >= C − P`. This simplified comparison excludes sunk costs and does not guarantee rational behavior. No finite fixed bond can force performance after an unbounded adverse price move.

The optional solver ETH profitability gate uses configured estimates, not realized future fees. Admission caps and reserves limit one solver's exposure; they do not constrain every participant or every intent.

## Work is not collateral

A qualifying proof returns the winning bond even if the adversary supplied the witness. The bond therefore does not add to the cost of a successfully accepted false-payment construction. A user and solver controlled by the same actor can also cycle principal and bond through expiry without creating a penalty paid to an independent victim.

The proof verifies one chosen-key RandomX threshold. It does not enforce one independently purchased work result per swap. A work block may commit to several distinct payment transactions, allowing qualifying work to be shared. The required threshold is not summed over those swaps, and there is no contract-wide cap connecting aggregate escrow value to work difficulty.

This makes the chosen-key work assumption and aggregate value exposure central to the [security model](/security/trust-model/). Raising the difficulty multiplier raises the expected RandomX search effort for a fabricated commitment under the hardness assumption. Converting that effort into a monetary security budget also requires modeling hardware costs and the aggregate value covered by shared work.

## Sources

- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/contracts/src/EthXmrIntentSwap.sol)
- [chainjump · SECURITY.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/SECURITY.md)
- [chainjump · SPECIFICATION.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/SPECIFICATION.md)
- [chainjump-solver · src/preflight.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/preflight.rs)

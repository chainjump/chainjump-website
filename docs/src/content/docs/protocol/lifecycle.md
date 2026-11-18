---
title: "Swap lifecycle"
description: "Exact auction, settlement, and expiry transitions, including boundary timestamps and payout behavior."
sidebar:
  order: 2
---

The contract exposes four actions. Let `t₀` be the creation block timestamp, `A` the auction duration, and `W` the settlement window:

```text
auctionEnd = t₀ + A
deadline   = auctionEnd + W
bond       = floor(ethPrincipal × BOND_BPS / 10,000)
```

## Creation

`createIntent` requires positive principal, minimum XMR, height, and difficulty; exactly 95 recipient bytes; and an in-range window. Address contents are validated by the proof guest, so callers must supply a supported address.

The user is the caller. Initially `bestSolver` is zero and `bestXmrAmount = minXmrAmount − 1`.

## Bidding

Before `auctionEnd`, `placeBid` requires a strictly higher XMR amount and exactly one bond, including for a self-rebid. The first bid may equal the user's minimum.

The previous bond is returned with a **10,000-gas call**. If that refund fails, the bond remains trapped. A replacement bid requires **100,000 gas remaining** before the refund call. The auction never extends and needs no separate close or acceptance transaction.

## Settlement

`settle` requires a winner, unused transaction/output markers, and a valid proof for the immutable program key and live terms. Its allowed interval is:

```text
auctionEnd <= block.timestamp < deadline
```

Anyone may submit the proof; **principal plus bond** goes to the stored winner.

## Expiry

| Live state | Earliest expiry | Original user receives |
| --- | --- | --- |
| No winner | `timestamp >= auctionEnd` | Principal |
| Winner, still unsettled | `timestamp >= deadline` | Principal plus winning bond |

Anyone may call `expire`; there is no caller bounty or automatic refund.

Both terminal actions delete the live row and emit an event. ETH-transfer failure reverts the entire action, including markers and events. Afterwards, `getSwap` returns `SwapNotFound`; use events to distinguish settlement from expiry. There is no early cancellation, alternate payout address, or reversal.

## Sources

- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/fa9ee4cb7c37ffb76eb20be6e1ce6b952c0edc50/contracts/src/EthXmrIntentSwap.sol)
- [chainjump · docs/GAS_DERIVATION.md](https://github.com/chainjump/chainjump/blob/fa9ee4cb7c37ffb76eb20be6e1ce6b952c0edc50/docs/GAS_DERIVATION.md)
- [chainjump · SPECIFICATION.md](https://github.com/chainjump/chainjump/blob/fa9ee4cb7c37ffb76eb20be6e1ce6b952c0edc50/SPECIFICATION.md)

---
title: "Swap lifecycle"
description: "Exact auction, settlement, and expiry transitions, including boundary timestamps and payout behavior."
sidebar:
  order: 2
---

The contract stores only live swaps. Terminal actions delete that storage entry and leave events as the historical record. Its four state-changing methods are `createIntent`, `placeBid`, `settle`, and `expire`; all use a reentrancy guard.

## Creation

Let `t₀` be the creation block timestamp, `A` the immutable auction duration, and `W` the selected settlement window:

```text
auctionEnd = t₀ + A
deadline   = auctionEnd + W
bond       = floor(ethPrincipal × BOND_BPS / 10,000)
```

Creation requires a nonzero principal, exactly 95 recipient bytes, nonzero minimum amount, minimum height, and difficulty, and an in-range window. The contract checks address length only. Unsupported address contents can therefore create an intent that no valid guest proof can settle.

The counter increments before constructing `keccak256(abi.encode(block.chainid, address(this), counter))`. Initially `bestSolver` is zero and `bestXmrAmount` is `minXmrAmount − 1`.

## Bidding

A bid is valid only while `block.timestamp < auctionEnd`. Its amount must strictly exceed the stored best amount. Consequently the first bid can equal the user's minimum, and each later bid must improve by at least one piconero. The bidder sends exactly one bond with every bid, including a self-rebid.

The new bidder replaces the old winner immediately. The contract attempts to return the old bond with a 10,000-gas call. A failed refund is ignored and that bond remains trapped; there is no later withdrawal method. A pre-call gas check requires 100,000 gas remaining and reverts the entire replacement bid if unmet.

The auction never extends. There is no explicit close, acceptance, or award transaction. At `timestamp == auctionEnd`, bidding is closed and settlement can begin if a winner exists.

## Settlement

Anyone can submit `settle`, but the payout always goes to the stored winning solver. The contract requires:

1. A live swap with a winning solver.
2. `auctionEnd <= block.timestamp < deadline`.
3. An unused transaction ID and unused recipient/output pair.
4. A proof beginning with the fixed SP1 selector and verifying for the immutable program key and reconstructed journal.

On success, the contract marks both replay identifiers, deletes the live swap, emits `SwapSettled`, and transfers principal plus the winner's bond. If the transfer fails, the entire transaction reverts, including the deletion, event, and replay markers.

## Expiry

| Live state | Earliest valid expiry | Recipient | Amount |
| --- | --- | --- | --- |
| No winning solver | `timestamp >= auctionEnd` | Original user | Principal |
| Winning solver exists | `timestamp >= deadline` | Original user | Principal + winning bond |

Expiry is permissionless, with no caller bounty. Its ETH transfer is also exact-or-revert. There is no automatic execution, early cancellation, alternate payout address, or pull-payment balance.

A late Monero payment or late proof cannot reopen an expired swap. A successful settlement cannot be reversed by expiry. Both terminal states make `getSwap` revert with `SwapNotFound`, so event history is necessary to tell them apart.

## Sources

- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/contracts/src/EthXmrIntentSwap.sol)
- [chainjump · docs/GAS_DERIVATION.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/docs/GAS_DERIVATION.md)
- [chainjump · SPECIFICATION.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/SPECIFICATION.md)

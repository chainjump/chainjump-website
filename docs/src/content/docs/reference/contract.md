---
title: "Contract interface"
description: "All external actions, read methods, deployment parameters, and live-state fields."
sidebar:
  order: 2
---

`EthXmrIntentSwap` is the immutable native-ETH escrow contract. All amounts use integer base units; see [units and identifiers](/reference/units-and-identifiers/). This reference describes the pinned v0.5 implementation.

## Constructor

```solidity
constructor(
    address sp1Verifier,
    bytes32 programVKey,
    uint32 bondBps,
    uint32 auctionSeconds,
    uint32 minSettlementWindowSeconds,
    uint32 maxSettlementWindowSeconds
)
```

The verifier must have code; the program key must be nonzero. Bond basis points, auction seconds, and minimum window must be positive; minimum window must not exceed maximum. There is no constructor cap of 10,000 on `bondBps`. The [current deployment](/reference/deployment/) uses 500.

## State-changing methods

```solidity
function createIntent(
    bytes calldata recipientAddress,
    uint64 minXmrAmount,
    uint64 minPaymentHeight,
    uint128 randomxDifficulty,
    uint32 settlementWindowSeconds
) external payable returns (bytes32 swapId);

function placeBid(bytes32 swapId, uint64 bidXmrAmount) external payable;

function settle(
    bytes32 swapId,
    bytes32 txid,
    bytes32 outputKey,
    bytes calldata proof
) external;

function expire(bytes32 swapId) external;
```

| Action | ETH value | Authorization and result |
| --- | --- | --- |
| `createIntent` | Positive principal | Caller becomes user; stores immutable intent terms. |
| `placeBid` | Exactly `floor(principal × BOND_BPS / 10,000)` | Any caller before close, strictly higher amount; replaces winner. |
| `settle` | Zero | Any caller within the settlement interval with valid proof; pays stored winner. |
| `expire` | Zero | Any caller after the applicable expiry boundary; pays stored user. |

All four actions are nonreentrant. Checked Solidity arithmetic applies; out-of-range values and overflow are not rounded or wrapped into valid terms. Bids do not extend the auction. Settlement/expiry recipients are not selectable by the caller.

## Live state

`getSwap(bytes32 swapId)` returns the following `LiveSwap` tuple, or reverts with `SwapNotFound`:

| Field | Type | Meaning |
| --- | --- | --- |
| `user` | `address` | Original caller and refund recipient |
| `recipientAddress` | `bytes` | Exact 95-byte recipient |
| `ethPrincipal` | `uint256` | Native ETH principal in wei |
| `bestSolver` | `address` | Current winner; zero before the first bid |
| `bestXmrAmount` | `uint64` | Winning piconero; minimum minus one before bidding |
| `minPaymentHeight` | `uint64` | Minimum height checked in the miner transaction |
| `randomxDifficulty` | `uint128` | Fixed work threshold |
| `auctionEndTimestamp` | `uint256` | First timestamp at which bidding is closed |
| `deadlineTimestamp` | `uint256` | First timestamp at which winning-bid settlement is too late |

Terminal swaps are deleted. `getSwap` alone cannot distinguish unknown, settled, and expired IDs. Reconstruct those outcomes from [events](/reference/events-and-errors/).

## Other read methods

| Getter | Return type | Meaning |
| --- | --- | --- |
| `SP1_VERIFIER()` | `address` | Immutable gateway |
| `PROGRAM_VKEY()` | `bytes32` | Immutable guest key |
| `BOND_BPS()` | `uint32` | Immutable bond basis points |
| `AUCTION_SECONDS()` | `uint32` | Immutable auction duration |
| `MIN_SETTLEMENT_WINDOW_SECONDS()` | `uint32` | Inclusive minimum window |
| `MAX_SETTLEMENT_WINDOW_SECONDS()` | `uint32` | Inclusive maximum window |
| `SP1_VERIFIER_SELECTOR()` | `bytes4` | `0x4388a21c` |
| `BID_REFUND_GAS()` | `uint256` | `10,000` gas passed to displaced-bidder refunds |
| `MIN_GAS_BEFORE_REFUND()` | `uint256` | `100,000` pre-refund gas threshold |
| `intentCounter()` | `uint256` | Number used in generating unique swap IDs |
| `usedTxid(bytes32)` | `bool` | Whether that transaction ID has settled |
| `usedOutputKey(bytes32)` | `bool` | Whether that **recipient/output nullifier hash** has settled |

There is no owner, fee collector, upgrade, pause, cancellation, withdrawal, or rescue interface. Failed displaced-bidder refunds remain trapped. Failed terminal transfers revert the entire action; see the [lifecycle](/protocol/lifecycle/).

## Sources

- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/contracts/src/EthXmrIntentSwap.sol)
- [chainjump · docs/GAS_DERIVATION.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/docs/GAS_DERIVATION.md)

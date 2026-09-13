---
title: "Tracking and refunds"
description: "Follow an intent, interpret transaction status, and recover ETH when expiry is available."
sidebar:
  order: 4
---

Open **History** with the Ethereum account that created the intent. History is tied to that account and the current deployment. The website reconstructs swaps from indexed contract events; terminal swaps no longer have a live contract row.

## Read the lifecycle

| Stage | Meaning | Next action |
| --- | --- | --- |
| Creation pending | A wallet transaction has not yet produced a verified creation event. | Track that transaction. |
| Auction open | The 61-second bidding period is active. | Wait for the result. |
| Winner selected | A highest bidder exists and the auction has closed. | The solver must pay and settle before the deadline. |
| Settled | A valid proof was accepted and the winner received ETH. | Check receipt and spendability in your Monero wallet independently. |
| Refund eligible | No bid exists after the auction, or a winner has missed the deadline. | Submit `expire` or wait for someone else to do so. |
| Expired | The contract paid the refundable ETH to the original user. | Check the successful expiry transaction. |

These are explanatory stages, not an additional on-chain status enum. A countdown reaching zero does not execute a refund.

## Refund amounts and timing

Let `P` be the ETH principal and `B = floor(P × 500 / 10,000)` the deployed bond:

- **No winning bid:** `expire(swapId)` becomes valid at the auction end and sends **P** to the original user.
- **Winning bid, no settlement:** expiry becomes valid at the settlement deadline and sends **P + B** to the original user.

The refund recipient is always the address that created the intent. Any account can call expiry, but the caller receives no contract reward and pays its own Ethereum gas. Gas spent creating or expiring an intent is not reimbursed by the protocol.

Settlement requires `timestamp < deadline`; winning-bid expiry requires `timestamp >= deadline`. There is no cancellation during the auction or early exit after a winning bid.

## Request a refund in the application

1. Locate the intent in History and wait for fresh indexed data to show refund eligibility.
2. Review the account, swap, and expected refund. Submit the expiry transaction through your wallet.
3. Wait for a successful receipt containing the matching `SwapExpired` event. A pending hash is not completion.

Stale index data disables the refund action until it refreshes. If another caller has already expired the intent or a solver settled first, a competing action can revert. Check the terminal event before retrying.

If the user is a smart contract that rejects the ETH transfer, expiry reverts in full. There is no alternate refund address, pull-withdrawal method, or administrator recovery path.

## Pending, replaced, and uncertain transactions

The browser stores deployment-bound pending transaction details locally and resumes tracking across reloads, wallet disconnects, and network changes. Keep the original hash if you clear browser storage or use a different browser.

A three-minute UI confirmation timeout means **uncertain**, not failed. **Check again** resumes the existing hash. The tracker examines receipts and bounded sender/nonce history to identify replacements and cancellations, and requires the expected Chainjump event to confirm an action. It does not infer success from a nonce change alone.

History polls while open or while relevant activity is being tracked. Its block stability policy assumes only a tip replacement; this is not Ethereum consensus finality. See the [website architecture](/developers/website-and-api/) for the index's failure behavior.

## Sources

- [chainjump-website · src/lib/history.ts](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/src/lib/history.ts)
- [chainjump-website · src/lib/transaction-tracker.ts](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/src/lib/transaction-tracker.ts)
- [chainjump-website · src/lib/receipts.ts](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/src/lib/receipts.ts)
- [chainjump-website · server/event-index.mjs](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/server/event-index.mjs)
- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/contracts/src/EthXmrIntentSwap.sol)

---
title: "Troubleshooting"
description: "Diagnose user-facing failures without creating duplicate intents or confusing proof settlement with Monero finality."
sidebar:
  order: 4
---

Start with the swap ID, Ethereum transaction hash, creating account, and the exact displayed error. These identifiers let you distinguish an intent that never existed from a live intent or a terminal event.

## The form will not open review

| Symptom | Likely boundary | What to check |
| --- | --- | --- |
| Unsupported recipient | Address domain or checksum failed. | Use a 95-character mainnet standard address or subaddress from your wallet. |
| Quote unavailable or stale | Fresh market observations are unavailable. | Wait for a fresh cache observation; do not interpret an old displayed number as executable. |
| Monero observations disagree | Too few healthy nodes, excessive tip spread, or excessive difficulty spread. | Retry after observations recover. |
| Amount too small | The computed amount after the 0.003 XMR deduction is nonpositive. | Review the principal and minimum calculation. |
| Insufficient ETH | Principal plus gas exceeds the wallet balance. | Leave ETH for fees and inspect the wallet's estimate. |
| Wrong network or account | Wallet context differs from the reviewed intent. | Return to mainnet and the intended account, then review again. |

## My creation or refund is still pending

Use **Check again** for the saved transaction. A wallet prompt, RPC acknowledgement, or elapsed timeout is not a confirmed contract event. Inspect its mainnet receipt and any replacement transaction from the same account and nonce. Avoid submitting a second creation merely because the first is slow; both may eventually create funded intents.

If a transaction reverted, its attempted state change did not occur, although gas can have been spent. Read the receipt and fresh history before deciding whether another action is valid. A refund race may simply mean another caller already completed expiry.

## Nobody bid

The minimum XMR may exceed solver pricing, the amount may be uneconomical, or solvers may lack available outputs, ETH, proof budget, or timing capacity. Solver policy is stricter than basic contract validity. A valid intent does not guarantee a bid.

After the auction closes without a bidder, expiry returns the principal. If you create a later intent with different terms, the earlier intent still needs its own terminal action.

## The winner did not settle

Solvers depend on Monero propagation, an eligible work block, proof generation, Ethereum inclusion, and their own operations. Missing any required step before the deadline can cost the winner its bond. After the deadline, expiry returns the principal plus that bond. The contract does not automatically extend the window for outages.

## Ethereum says settled, but my wallet does not show spendable XMR

Refresh your wallet against a trusted Monero daemon and confirm the receiving wallet/address. Normal Monero output maturity can delay spending even when a transaction has been observed.

Once settled, the live intent is deleted and the contract has no dispute, reversal, or late-refund mechanism. See the [security model](/security/trust-model/) and [payment predicate](/proofs/payment/).

## History is unavailable

The event index fails closed on unsupported reorganization or stale data. Wallet balances and history are separate reads; a visible balance does not prove the history index is fresh. Preserve transaction hashes and inspect the [deployed contract](/reference/deployment/). Do not assume an unavailable website has cancelled an on-chain intent.

## Sources

- [chainjump-website · README.md](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/README.md)
- [chainjump-website · src/components/IntentForm.tsx](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/src/components/IntentForm.tsx)
- [chainjump-website · src/lib/transaction-tracker.ts](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/src/lib/transaction-tracker.ts)
- [chainjump-solver · src/preflight.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/preflight.rs)
- [chainjump · SECURITY.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/SECURITY.md)

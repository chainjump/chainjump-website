---
title: "Troubleshooting"
description: "Diagnose user-facing failures without creating duplicate intents or confusing proof settlement with Monero finality."
sidebar:
  order: 5
---

Keep the swap ID, Ethereum transaction hash, wallet account, and displayed error when investigating a problem.

| Problem | Action |
| --- | --- |
| Recipient rejected | Use a valid 95-character Monero mainnet standard address or subaddress from your wallet. |
| Quote unavailable or Monero nodes disagree | Wait for fresh observations, then review again. |
| Amount too small | Increase the principal or review the minimum after the pricing deduction. |
| Insufficient ETH | Leave ETH for gas as well as the principal. |
| Wrong network or account | Select Ethereum mainnet and the account that created the swap. |
| Transaction pending or confirmation uncertain | Use **Check again** and inspect the existing hash before submitting another creation. |
| No solver bid | Review your price and window. Solvers also need available inventory and proof capacity. Request expiry after the auction. |
| Winner missed the deadline | Request expiry for the principal plus winning bond. |
| Refund reverted | Check whether someone already settled or expired the swap, and whether its deadline has passed. |
| Settled but XMR unavailable | Refresh the correct wallet against a trusted Monero daemon; ordinary output maturity still applies. |
| History unavailable | Keep the hashes and inspect the [contract](/reference/deployment/). Website downtime does not cancel an intent. |

See [tracking and refunds](/guides/tracking-and-refunds/) for timing and payout rules. A reverted transaction can still cost gas; a successful settlement cannot be reversed through the contract.

## Sources

- [chainjump-website · README.md](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/README.md)
- [chainjump-website · src/components/IntentForm.tsx](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/src/components/IntentForm.tsx)
- [chainjump-website · src/lib/transaction-tracker.ts](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/src/lib/transaction-tracker.ts)
- [chainjump-solver · src/preflight.rs](https://github.com/chainjump/chainjump-solver/blob/c8c6f1f7b0128ff00db473cd5c03ebcd52b78857/src/preflight.rs)
- [chainjump · SECURITY.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/SECURITY.md)

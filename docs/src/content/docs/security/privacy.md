---
title: "Privacy and disclosure"
description: "What Ethereum observers, infrastructure operators, and provers can learn from a swap."
sidebar:
  order: 2
---

A Chainjump swap publicly links an Ethereum account to a Monero recipient. Zero knowledge protects private witness material beyond the public statement.

## Public on Ethereum

| Action | Published information |
| --- | --- |
| Creation | User, recipient address, ETH principal, minimum XMR, height, difficulty, and deadlines |
| Bidding | Solver identities and XMR amounts |
| Settlement | Swap ID, Monero transaction ID, and selected output key in calldata |

Terminal storage deletion does not erase transaction history. A fresh Monero subaddress reduces address reuse but remains visible in the intent.

## Provers and infrastructure

A remote prover receives the witness, including transaction components, outgoing-proof data, inclusion paths, and work blobs. The wallet's transaction secret key is not a witness field, but the witness reveals payment relationships. Select prover identities accordingly.

RPC providers can observe requests and simulations. Private submission must protect transaction delivery from public-mempool or searcher sharing; HTTPS alone does not establish that policy.

## Local records

Solver state, artifacts, logs, and backups contain payment and transaction recovery data. Remote errors can echo sensitive material even when solver-authored log fields omit credentials. Restrict access to these records and wallet/requester secrets.

The website stores pending transaction information in the browser. A shared browser profile can expose it; clearing storage does not cancel a transaction.

## Sources

- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/contracts/src/EthXmrIntentSwap.sol)
- [chainjump · docs/WITNESS_FORMAT.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/docs/WITNESS_FORMAT.md)
- [chainjump · SECURITY.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/SECURITY.md)
- [chainjump-solver · src/logging.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/logging.rs)
- [chainjump-solver · config/example.toml](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/config/example.toml)
- [chainjump-website · src/lib/pending-transactions.ts](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/src/lib/pending-transactions.ts)

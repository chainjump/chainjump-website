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

The solver example submits public stdin while restricting prover bids to its configured whitelist. A whitelist does not make the input confidential. Review both disclosure policy and prover identities before using that configuration.

RPC providers can observe requests and simulations. Private submission must protect initial and repeated transaction delivery from public-mempool or searcher sharing. Providers used for pre-signing simulations must also keep their calldata confidential; HTTPS alone does not establish those policies. Revert-inclusion tests do not prove privacy.

Monero recovery relays are trusted data sources after the primary fails, as well as payment propagation nodes. Their startup witness-data checks establish required capabilities, not independent ownership or confidentiality.

## Local records

Solver state, artifacts, logs, and backups contain payment and transaction recovery data. Remote errors can echo sensitive material even when solver-authored log fields omit credentials. Restrict access to these records and wallet/requester secrets.

The website stores pending transaction information in the browser. A shared browser profile can expose it; clearing storage does not cancel a transaction.

## Sources

- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/fa9ee4cb7c37ffb76eb20be6e1ce6b952c0edc50/contracts/src/EthXmrIntentSwap.sol)
- [chainjump · docs/WITNESS_FORMAT.md](https://github.com/chainjump/chainjump/blob/fa9ee4cb7c37ffb76eb20be6e1ce6b952c0edc50/docs/WITNESS_FORMAT.md)
- [chainjump · SECURITY.md](https://github.com/chainjump/chainjump/blob/fa9ee4cb7c37ffb76eb20be6e1ce6b952c0edc50/SECURITY.md)
- [chainjump-solver · src/logging.rs](https://github.com/chainjump/chainjump-solver/blob/46a5e1f9b154494a62f5d8f767b1631a41686ad9/src/logging.rs)
- [chainjump-solver · config/example.toml](https://github.com/chainjump/chainjump-solver/blob/46a5e1f9b154494a62f5d8f767b1631a41686ad9/config/example.toml)
- [chainjump-website · src/lib/pending-transactions.ts](https://github.com/chainjump/chainjump-website/blob/c2357f57f1e6e8f5bfa051fa6149aa6959e0f86f/src/lib/pending-transactions.ts)

- [chainjump-solver · docs/DEPLOYMENT_CHECKLIST.md](https://github.com/chainjump/chainjump-solver/blob/46a5e1f9b154494a62f5d8f767b1631a41686ad9/docs/DEPLOYMENT_CHECKLIST.md)
- [chainjump-solver · src/monero_rpc.rs](https://github.com/chainjump/chainjump-solver/blob/46a5e1f9b154494a62f5d8f767b1631a41686ad9/src/monero_rpc.rs)

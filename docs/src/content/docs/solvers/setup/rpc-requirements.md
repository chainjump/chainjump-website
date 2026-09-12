---
title: "RPC and confirmation requirements"
description: "Exact Ethereum read anchoring, private submission behavior, Monero trust boundaries, and the supported reorganization model."
sidebar:
  order: 3
---

Provider behavior is part of the solver's operating contract. Successful HTTPS requests alone do not qualify an endpoint for this role.

## Ethereum coherent reads

Configure a primary read endpoint and at least one secondary. Every coherent operation probes the read providers, excludes unhealthy or unattested responses, and starts with the freshest eligible provider. It verifies mainnet chain ID and the configured deployed runtime hash.

State reads use EIP-1898 selectors of the form:

```json
{"blockHash": "0x…", "requireCanonical": true}
```

That exact-hash support is required for `eth_call`, `eth_getBalance`, `eth_getCode`, and `eth_getTransactionCount`. A failed operation discards partial results before retrying. A fallback must serve the originally selected canonical block with matching hash, height, timestamp, and base fee; it cannot silently move the operation to an older view.

A completed EVM revert or state/anchor invariant failure stops the operation. Ordinary reads select one provider; they are not a voting quorum. Providers are assumed honest but may lag or fail. Repeated URLs are allowed for testing and offer no independent failover.

The example rejects blocks more than 60 seconds old or 15 seconds ahead of the host clock. New exposure also stops for provider height spread above two blocks or different hashes at the same height. This admission gate does not strand durably signed transactions: committed recovery continues using healthy reads.

## Private Ethereum submission

At least two explicit submission entries are required. Raw signed transactions go only to this list, including recovery rebroadcasts. There is no fallback to ordinary read providers.

At least one endpoint must be both a read provider and an approved private submission provider. Sensitive pre-signing `eth_call` simulations use only that intersection. Qualify each service's confidentiality policy: no public-mempool fallback or searcher sharing outside the protected delivery path. HTTPS alone does not establish that policy.

**The private path must include otherwise valid transactions whose execution reverts.** A simulation may succeed before a race changes the state. Revert-filtering services can leave the signed nonce unconsumed and block later obligations. The solver does not replace fees, cancel at the same nonce, or create a new transaction identity to escape that condition.

Submission acknowledgement is not canonical inclusion. On timeout or ambiguous failure, recover the exact persisted signed bytes and check receipts through read providers.

## Confirmations and auction timing

The supported Ethereum reorganization model permits replacement of the current tip. The default/minimum `confirmations = 2` counts the inclusion block as one and one successor as two. This is an operational stability policy, not Ethereum consensus finality or protection against arbitrary deep reorganizations.

Discovery can observe an intent in the current tip and prepare speculatively. Signing a new bid requires exactly one canonical successor to the creation block, unchanged live terms, and more than 12 seconds before auction close on both the canonical and host clocks. The solver repeats its checks after simulation and before persistence.

Before the first Monero relay, the award anchor must reach configured depth, preserve the winner and terms, and leave sufficient payment time. Raising confirmations also requires reviewing the timing reserves.

## Monero services

One synchronized, non-bootstrap mainnet daemon supplies trusted chain data. At least two fallback propagation daemons on distinct hosts supply admission height signals and later raw-transaction propagation, not trusted witness facts.

Before a fresh bid, the configured daemons must satisfy the tip-skew policy, three blocks in the example. A fallback propagation failure after commitment must not suppress necessary recovery. Wallet RPC remains authenticated and loopback-only; the wallet's own configured daemon determines the first relay path.

## Sources

- [chainjump-solver · config/example.toml](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/config/example.toml)
- [chainjump-solver · src/ethereum.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/ethereum.rs)
- [chainjump-solver · src/runner.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/runner.rs)
- [chainjump-solver · src/monero.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/monero.rs)
- [chainjump-solver · docs/OPERATIONS.md](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/docs/OPERATIONS.md)
- [chainjump-solver · docs/BID_PIPELINING.md](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/docs/BID_PIPELINING.md)

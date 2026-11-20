---
title: "RPC and confirmation requirements"
description: "Exact Ethereum read anchoring, private submission behavior, Monero trust boundaries, and the supported reorganization model."
sidebar:
  order: 3
---

Follow [IMPORTANT](/solvers/important/) and configure the following provider behavior before bidding.

## Ethereum coherent reads

Supply a primary and at least one secondary read endpoint. Providers must serve mainnet and match the configured runtime hash. Required methods—`eth_call`, `eth_getBalance`, `eth_getCode`, and `eth_getTransactionCount`—must support EIP-1898:

```json
{"blockHash": "0x…", "requireCanonical": true}
```

Each operation starts with the freshest eligible provider. Fallback must serve the same canonical block, including its hash, height, timestamp, and base fee. Failed partial reads are discarded; completed reverts and invariant failures stop the operation. This is provider failover, not quorum voting.

Example limits reject blocks over **60 seconds old** or **15 seconds ahead**. A provider height spread above **two blocks**, or conflicting hashes at one height, stops new exposure while committed recovery continues.

## Private Ethereum submission

Configure at least **two explicit private submission entries**, including one that also serves reads for sensitive simulations. Signed transactions and recovery rebroadcasts use only this list.

Providers must protect delivery from public-mempool/searcher exposure and **include otherwise valid reverting transactions**. Revert filtering can leave a nonce unconsumed and block later obligations. The solver has no fee-bump or same-nonce cancellation path.

After an ambiguous response, reconcile receipts and rebroadcast the persisted signed bytes. A submission acknowledgement is not inclusion.

## Confirmations and auction timing

The supported model permits replacement of the current Ethereum tip. Minimum/default **two confirmations** count inclusion plus one successor; deeper reorganizations are outside that model.

A fresh bid requires exactly one canonical successor to creation, unchanged terms, and more than **12 seconds** before auction end on both chain and host clocks. Before first Monero relay, the award must reach configured depth and leave the required payment time. Ethereum reads must also resolve the pinned SP1 gateway’s `routes(bytes4)` call at a canonical block. A missing or frozen verifier prevents bid and Monero payment broadcasts. Increasing confirmation depth requires reviewing timing reserves.

## Monero services

Use one trusted, synchronized, non-bootstrap mainnet daemon. Restricted public RPC is supported when it supplies the required block, seed, miner transaction and split/pruned payment data. Configure at least two separately hosted recovery relays, approved as honest sources of the same chain, transaction and witness data. Every endpoint must pass startup qualification.

When a daemon omits `pow_hash`, the solver computes it locally with the pinned RandomX implementation and checks the block difficulty. Computation runs on a blocking worker, serialized to bound memory, and successful results are cached by block and seed hashes. Repeated reads still fetch block and seed data from the selected provider. A malformed nonempty hash is rejected. The measured uncached local computation is approximately three seconds per block on the rehearsal host; it does not require an unrestricted node.

The example admits a tip skew of at most **three blocks**. Wallet RPC must be authenticated and loopback-only. Before selecting a remote HTTPS daemon, the solver verifies its certificate chain, validity and hostname against the configured public CA bundle. It then sends the verified leaf certificate's SHA-256 fingerprint through `set_daemon`, with arbitrary-certificate acceptance disabled. Each selection performs a fresh verification, including after wallet restart or certificate rotation.

Primary failure creates a durable bidding halt that survives process restart. Qualified relays can finish existing payments and witnesses. Repair the primary, inspect the incident and explicitly acknowledge it before new bids resume. A failed local PoW calculation or incomplete witness data prevents fresh admission; propagation acceptance alone never proves payment inclusion.

## Sources

- [chainjump-solver · config/example.toml](https://github.com/chainjump/chainjump-solver/blob/46a5e1f9b154494a62f5d8f767b1631a41686ad9/config/example.toml)
- [chainjump-solver · src/ethereum.rs](https://github.com/chainjump/chainjump-solver/blob/46a5e1f9b154494a62f5d8f767b1631a41686ad9/src/ethereum.rs)
- [chainjump-solver · src/runner.rs](https://github.com/chainjump/chainjump-solver/blob/46a5e1f9b154494a62f5d8f767b1631a41686ad9/src/runner.rs)
- [chainjump-solver · src/monero.rs](https://github.com/chainjump/chainjump-solver/blob/46a5e1f9b154494a62f5d8f767b1631a41686ad9/src/monero.rs)
- [chainjump-solver · docs/OPERATIONS.md](https://github.com/chainjump/chainjump-solver/blob/46a5e1f9b154494a62f5d8f767b1631a41686ad9/docs/OPERATIONS.md)
- [chainjump-solver · docs/BID_PIPELINING.md](https://github.com/chainjump/chainjump-solver/blob/46a5e1f9b154494a62f5d8f767b1631a41686ad9/docs/BID_PIPELINING.md)

- [chainjump-solver · src/monero_rpc.rs](https://github.com/chainjump/chainjump-solver/blob/46a5e1f9b154494a62f5d8f767b1631a41686ad9/src/monero_rpc.rs)
- [chainjump-deployment-test · docs/evidence/PROVIDER-QUALIFICATION-2026-11-12.md](https://github.com/chainjump/chainjump-deployment-test/blob/85ba14ade7f999de5512552210888e048a91fa1a/docs/evidence/PROVIDER-QUALIFICATION-2026-11-12.md)

---
title: "Mainnet deployment"
description: "Exact current v0.5 deployment identity, immutable settings, and a dated read-only verification observation."
sidebar:
  order: 1
---

The website uses this **v0.5 Ethereum mainnet deployment**. Its contract parameters and guest identity are immutable.

The recorded deployment uses its original immutable guest key. The current SP1 6.10.0 candidate has a new key and pending proof/gateway validation; it requires a separate deployment and matching solver release.

## Contract and transaction

| Field | Value |
| --- | --- |
| Network | Ethereum mainnet, chain ID `1` |
| Contract | `0x06e5bea7e937e3b437a1d3009e338191a60c5285` |
| Deployment block | `25922159` |
| Deployment block hash | `0x21df74e5e3290cf210b1e7a96744669c48ba6e99a79021b908da06c8b9f53c7c` |
| Deployment transaction | `0xf5edb383a8696f2677ba20f60f68db46b2eed7ff9874130ea9ab0e8868c2c7a6` |
| Deployed runtime Keccak-256 | `0x4988a9a5a7781bea1a261457cf16ee0c35c4f9bea19eee67aefb3e5dc16f4d4b` |

The runtime hash includes constructor immutables and differs from the unlinked compiler artifact.

## Immutable parameters

| Getter | Value |
| --- | --- |
| `BOND_BPS()` | `500` (5%, rounded down in wei) |
| `AUCTION_SECONDS()` | `61` |
| `MIN_SETTLEMENT_WINDOW_SECONDS()` | `3600` (1 hour) |
| `MAX_SETTLEMENT_WINDOW_SECONDS()` | `86400` (24 hours) |
| `SP1_VERIFIER()` | `0x397a5f7f3dbd538f23de225b51f532c34448da9b` |
| `PROGRAM_VKEY()` | `0x001b23c8e36754d79a501db878ef6c9e79ed97901e108b243d3564550a0bee1d` |
| `SP1_VERIFIER_SELECTOR()` | `0x4388a21c` |

The website offers 2–24 hour windows and defaults to 24 hours. The contract accepts 1–24 hours; the example solver requires at least two.

## Verification observation

On **2026-09-12T04:32:42.066Z**, a read-only check through one configured provider matched chain ID, runtime, all six immutable getters, and the deployment block hash. Reads were anchored at block **25958959**, hash `0x453731e0eec8feb447beabaf71a7690e9e500555adbe79e3c6bf0386314ce145`, rechecked afterwards. This is a dated single-provider observation.

## Integrating safely

Bind clients to the chain ID, contract address, runtime hash, deployment scan start, verifier, and parent program key. Changing parameters or guest requires a new deployment with separate IDs and replay markers; existing intents do not migrate.

Use the pinned deployment guide below for release construction. Solver operators should follow [upgrade requirements](/solvers/setup/installation/#upgrades). Never substitute example placeholder addresses or deployment block `1`.

## Sources

- [chainjump-website · src/lib/fixtures/v05-mainnet-deployment.json](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/src/lib/fixtures/v05-mainnet-deployment.json)
- [chainjump · artifacts/MANIFEST.json](https://github.com/chainjump/chainjump/blob/e8ae36295a0ccc82c122486efdae737fce7be64a/artifacts/MANIFEST.json)
- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/e8ae36295a0ccc82c122486efdae737fce7be64a/contracts/src/EthXmrIntentSwap.sol)
- [chainjump · docs/DEPLOYMENT.md](https://github.com/chainjump/chainjump/blob/e8ae36295a0ccc82c122486efdae737fce7be64a/docs/DEPLOYMENT.md)

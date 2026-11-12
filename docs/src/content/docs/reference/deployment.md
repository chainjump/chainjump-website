---
title: "Mainnet deployment"
description: "The September deployment retained for history, its immutable identity, and the separate SP1 6.10 release candidate."
sidebar:
  order: 1
---

The website retains this **September v0.5 Ethereum mainnet deployment** for history and refunds. New swaps are paused while the production solver is unavailable. Its contract parameters and SP1 6.3.1 guest identity are immutable.

The current SP1 6.10 release has a verified network proof, but it requires a new matching contract before serving swaps. The address below is not that new deployment. Updating the solver or website cannot change its program key.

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

Give a replacement deployment a separate API index database and retain the old database as historical evidence. Update the contract fixture, frontend binding, backend binding and scan start together after independent runtime/getter verification. Keep creation disabled until the matching solver and index are ready.

Use the pinned deployment guide below for release construction. Solver operators should follow [upgrade requirements](/solvers/setup/installation/#upgrades). Never substitute example placeholder addresses or deployment block `1`.

## Sources

- [chainjump-website · src/lib/fixtures/v05-mainnet-deployment.json](https://github.com/chainjump/chainjump-website/blob/d88313a9d9fd167428da7a026b945b70b4152520/src/lib/fixtures/v05-mainnet-deployment.json)
- [chainjump · artifacts/MANIFEST.json](https://github.com/chainjump/chainjump/blob/f15a5a5b7409d968e8c10b6382ae7f2ced364870/artifacts/MANIFEST.json)
- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/f15a5a5b7409d968e8c10b6382ae7f2ced364870/contracts/src/EthXmrIntentSwap.sol)
- [chainjump · docs/DEPLOYMENT.md](https://github.com/chainjump/chainjump/blob/f15a5a5b7409d968e8c10b6382ae7f2ced364870/docs/DEPLOYMENT.md)

- [chainjump-website · README.md](https://github.com/chainjump/chainjump-website/blob/d88313a9d9fd167428da7a026b945b70b4152520/README.md)

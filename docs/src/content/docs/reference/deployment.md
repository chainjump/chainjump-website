---
title: "Mainnet deployment"
description: "Exact current v0.5 deployment identity, immutable settings, and a dated read-only verification observation."
sidebar:
  order: 1
---

This is the **v0.5 Ethereum mainnet deployment used by the website** at the documented source snapshot. Contract parameters are immutable. These identifiers distinguish it from historical deployments and test contracts.

## Contract and transaction

| Field | Value |
| --- | --- |
| Network | Ethereum mainnet, chain ID `1` |
| Contract | `0x06e5bea7e937e3b437a1d3009e338191a60c5285` |
| Deployment block | `25922159` |
| Deployment block hash | `0x21df74e5e3290cf210b1e7a96744669c48ba6e99a79021b908da06c8b9f53c7c` |
| Deployment transaction | `0xf5edb383a8696f2677ba20f60f68db46b2eed7ff9874130ea9ab0e8868c2c7a6` |
| Deployed runtime Keccak-256 | `0x4988a9a5a7781bea1a261457cf16ee0c35c4f9bea19eee67aefb3e5dc16f4d4b` |

The runtime hash includes constructor immutables. It intentionally differs from the unlinked runtime hash in the protocol build manifest.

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

The website offers settlement windows of 2, 6, 12, or 24 hours, defaulting to 24 hours. That UI choice is narrower than the contract's inclusive 1–24 hour range. The example solver separately requires at least two hours.

## Verification observation

On **2026-09-12T04:32:42.066Z**, a read-only check through the website's one configured Ethereum provider verified chain ID, exact-block deployed runtime, all six immutable getter values, and the deployment block hash. The read anchor was block **25958959**, hash `0x453731e0eec8feb447beabaf71a7690e9e500555adbe79e3c6bf0386314ce145`; its canonical hash was rechecked after the reads.

This is a recorded single-provider observation, not an independent multi-provider attestation or a claim about every future RPC response. The earlier checked-in deployment fixture records verification at `2026-09-07T08:45:27Z`. The documentation repository retains only public verification results, never endpoint credentials.

## Integrating safely

Bind your client to the chain ID, exact contract address, runtime hash, deployment scan start, and parent guest key. Read the deployed parameters rather than assuming an example configuration contains them. The solver's `0x111…` values and deployment block `1` are placeholders to replace.

No function can change these immutables or move active intents to another deployment. A new release address has its own swap IDs and replay-marker storage. The website's history targets this deployment; it is not a universal index of every historical Chainjump contract.

See [contract interface](/reference/contract/), [release changes](/developers/deployment-and-upgrades/), and [source snapshots](/reference/sources/).

## Sources

- [chainjump-website · src/lib/fixtures/v05-mainnet-deployment.json](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/src/lib/fixtures/v05-mainnet-deployment.json)
- [chainjump · artifacts/MANIFEST.json](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/artifacts/MANIFEST.json)
- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/contracts/src/EthXmrIntentSwap.sol)

---
title: "Mainnet deployment"
description: "The SP1 6.10 mainnet deployment, immutable settings and verification evidence."
sidebar:
  order: 1
---

The current Ethereum mainnet contract binds the **SP1 6.10.0 guest**. It was deployed for mainnet testing on 2026-11-18 after proof verification and release preparation.

The website keeps the 1 XMR testing limit. The November 18 rehearsal used a separate 0.002 XMR solver ceiling and four concurrent workers; it does not establish liquidity for public 1 XMR swaps.

The [November 18 rehearsal record](https://github.com/chainjump/chainjump-website/blob/23a223dc3c9e26213496a2a1e9bd5a11871b8327/docs/RELEASE_STATUS.md)
contains the suite result, proof receipts and launch work identified at the time. This
page records the immutable deployment binding.

## Contract and transaction

| Field | Value |
| --- | --- |
| Network | Ethereum mainnet, chain ID `1` |
| Contract | `0x73f27b7eec07f16ffd2919509093f57a0178d6fa` |
| Deployment block | `26438763` |
| Deployment block hash | `0x1c436dd4bc4b0bf296f9618811e94e8f85dc31660cd034d8348986136dbc2b2d` |
| Deployment transaction | `0x384da69e86e5647d35c22dcf9e2ffe126eec65a010208f5a1e27fb96d82eca87` |
| Deployed runtime Keccak-256 | `0x90cbbc4307ac0fbe199a5eac40711a7b93c12904dab4950b3096966b61dbbcb2` |

The runtime hash includes constructor immutables and differs from the unlinked compiler artifact.

## Immutable parameters

| Getter | Value |
| --- | --- |
| `BOND_BPS()` | `500` (5%, rounded down in wei) |
| `AUCTION_SECONDS()` | `61` |
| `MIN_SETTLEMENT_WINDOW_SECONDS()` | `3600` (1 hour) |
| `MAX_SETTLEMENT_WINDOW_SECONDS()` | `86400` (24 hours) |
| `SP1_VERIFIER()` | `0x397a5f7f3dbd538f23de225b51f532c34448da9b` |
| `PROGRAM_VKEY()` | `0x006945b62356b350b569ca073dd722f3987c09f7aa0210aceb8bf592458d0796` |
| `SP1_VERIFIER_SELECTOR()` | `0x4388a21c` |

The website offers 2–24 hour windows and defaults to 24 hours. The contract accepts 1–24 hours; the example solver requires at least two.

## Verification observation

On **2026-11-18T01:51:10Z**, a separate readback through both configured endpoints matched chain ID, canonical deployment receipt and creation input, runtime, and all seven immutable getters. Runtime bytes matched the non-broadcast constructor simulation exactly. Reads were anchored at block **26438765**, hash `0x0dbe672cbdfe178cc53dc8a99c264a430520fe3c5b35d7facbd03d5a9c0e346c`, rechecked afterwards. Both endpoints use Chainstack; this is not evidence from independent infrastructure or an outside audit.

## Integrating safely

Bind clients to the chain ID, contract address, runtime hash, deployment scan start, verifier, and parent program key. Changing parameters or guest requires a new deployment with separate IDs and replay markers; existing intents do not migrate.

Give a replacement deployment a separate API index database and retain the old database as historical evidence. Update the contract fixture, frontend binding, backend binding and scan start together after independent runtime/getter verification.

Use the pinned deployment guide below for release construction. Solver operators should follow [upgrade requirements](/solvers/setup/installation/#upgrades). Never substitute example placeholder addresses or deployment block `1`.

## Sources

- [chainjump · artifacts/MANIFEST.json](https://github.com/chainjump/chainjump/blob/fa9ee4cb7c37ffb76eb20be6e1ce6b952c0edc50/artifacts/MANIFEST.json)
- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/fa9ee4cb7c37ffb76eb20be6e1ce6b952c0edc50/contracts/src/EthXmrIntentSwap.sol)
- [chainjump · docs/DEPLOYMENT.md](https://github.com/chainjump/chainjump/blob/fa9ee4cb7c37ffb76eb20be6e1ce6b952c0edc50/docs/DEPLOYMENT.md)

- [chainjump-website · README.md](https://github.com/chainjump/chainjump-website/blob/23a223dc3c9e26213496a2a1e9bd5a11871b8327/README.md)

- [chainjump-website · src/lib/fixtures/mainnet-deployment.json](https://github.com/chainjump/chainjump-website/blob/23a223dc3c9e26213496a2a1e9bd5a11871b8327/src/lib/fixtures/mainnet-deployment.json)

- [chainjump-website · docs/RELEASE_STATUS.md](https://github.com/chainjump/chainjump-website/blob/23a223dc3c9e26213496a2a1e9bd5a11871b8327/docs/RELEASE_STATUS.md)

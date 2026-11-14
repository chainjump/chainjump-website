---
title: "Mainnet deployment"
description: "The SP1 6.10 mainnet deployment, immutable settings, verification evidence and retained September history."
sidebar:
  order: 1
---

The current Ethereum mainnet contract binds the **SP1 6.10.0 guest**. It was deployed on 2026-11-14 after the current-guest proof gate and final release validation. New public swaps remain paused until matching funded solver capacity is available.

The website keeps the 2 XMR testing limit. The bounded deployment rehearsal has a separate 0.002 XMR solver ceiling and four concurrent workers; it does not establish liquidity for public 2 XMR swaps.

## Contract and transaction

| Field | Value |
| --- | --- |
| Network | Ethereum mainnet, chain ID `1` |
| Contract | `0xefbfe80dcb6cc26eef6504947cc902c6f5f0968e` |
| Deployment block | `26409701` |
| Deployment block hash | `0x90a27a8893b945135936cd92ec021cd9dc2f42f8b6725455c047cc5838638672` |
| Deployment transaction | `0xb3dc28905c97b5892685262553eca5425b3f2a28e0e1241179759ebc20dc5f17` |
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

On **2026-11-14T00:43:27Z**, a separate readback through both configured endpoints matched chain ID, canonical deployment receipt and creation input, runtime, and all seven immutable getters. Runtime bytes matched the non-broadcast constructor simulation exactly. Reads were anchored at block **26409708**, hash `0x7d3e8913561cde2a1f30838b0e31e0d0ca39c6b00200a64407beb696fea99d23`, rechecked afterwards. Both endpoints use Chainstack; this is not evidence from independent infrastructure or an outside audit.

## September history and refunds

The previous contract at `0x06e5bea7e937e3b437a1d3009e338191a60c5285` retains its SP1 6.3.1 program key. Updating software cannot change that immutable identity. Its separate database, browser pending records and [history/refund view](https://chainjump.org/september/#history) are retained. Existing intents and replay markers do not migrate to the current contract.

## Integrating safely

Bind clients to the chain ID, contract address, runtime hash, deployment scan start, verifier, and parent program key. Changing parameters or guest requires a new deployment with separate IDs and replay markers; existing intents do not migrate.

Give a replacement deployment a separate API index database and retain the old database as historical evidence. Update the contract fixture, frontend binding, backend binding and scan start together after independent runtime/getter verification. Keep creation disabled until the matching solver and index are ready.

Use the pinned deployment guide below for release construction. Solver operators should follow [upgrade requirements](/solvers/setup/installation/#upgrades). Never substitute example placeholder addresses or deployment block `1`.

## Sources

- [chainjump-website · src/lib/fixtures/v05-mainnet-deployment.json](https://github.com/chainjump/chainjump-website/blob/0354c064cb4c071913014340cc60a04d3422e4fa/src/lib/fixtures/v05-mainnet-deployment.json)
- [chainjump · artifacts/MANIFEST.json](https://github.com/chainjump/chainjump/blob/f15a5a5b7409d968e8c10b6382ae7f2ced364870/artifacts/MANIFEST.json)
- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/f15a5a5b7409d968e8c10b6382ae7f2ced364870/contracts/src/EthXmrIntentSwap.sol)
- [chainjump · docs/DEPLOYMENT.md](https://github.com/chainjump/chainjump/blob/f15a5a5b7409d968e8c10b6382ae7f2ced364870/docs/DEPLOYMENT.md)

- [chainjump-website · README.md](https://github.com/chainjump/chainjump-website/blob/0354c064cb4c071913014340cc60a04d3422e4fa/README.md)

- [chainjump-website · src/lib/fixtures/mainnet-deployment.json](https://github.com/chainjump/chainjump-website/blob/0354c064cb4c071913014340cc60a04d3422e4fa/src/lib/fixtures/mainnet-deployment.json)

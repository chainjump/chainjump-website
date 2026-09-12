---
title: "Architecture"
description: "Components, responsibilities, and the settlement statement in Chainjump v0.5."
sidebar:
  order: 1
---

Chainjump v0.5 is a bonded **ETH-to-XMR intent protocol**. A user escrows native ETH, solvers bid in XMR, and the winning solver can collect the principal and its bond by proving the fixed payment-and-work predicate. This deployment does not implement XMR-to-ETH swaps, wrapped assets, a liquidity pool, or a protocol token.

## Components and responsibilities

| Component | Responsibility | Boundary |
| --- | --- | --- |
| Ethereum contract | Escrow, ascending bids, timestamps, proof binding, replay markers, ETH payouts. | Recipient creation checks cover length; the guest validates the address. |
| SP1 guest | Decode the witness, verify the selected recipient output, transaction inclusion, bounded links, and full RandomX computation. | Implements the fixed payment-and-work statement described below. |
| SP1 verifier gateway | Verify a proof for the fixed program key and journal. | Cryptographic and verifier implementation assumptions remain. |
| Solver | Price intents, reserve XMR, bid, pay, build witnesses, obtain proofs, and settle. | Its admission and recovery policies are implementation choices. |
| Website and read API | Build transactions and present observations/history. | Wallets sign; the site cannot change contract rules. |
| Monero daemons and wallet RPC | Supply chain observations and construct/relay wallet payments. | Off-chain operational trust, not an on-chain oracle. |
| SP1 proving network | Produce a proof from the submitted private witness. | Availability, cost, and witness confidentiality are external dependencies. |

## The statement Ethereum accepts

The verified journal binds seven values: swap ID, exact recipient address bytes, winning XMR amount, minimum payment height, RandomX difficulty, transaction ID, and selected output key. The contract reconstructs the first five from the live award. The guest derives the transaction ID and output key.

The proof establishes that a qualifying selected output appears in a payment transaction, that this transaction and a height-bearing miner transaction share a committed transaction root, and that a work block commits through at most 64 links to that payment block. Full RandomX on the chosen work block and private key must meet the intent's threshold.

**Honest solvers reuse the work of Monero miners and do no new mining.** A fabricated commitment must meet the same configured RandomX target. The [security model](/security/trust-model/) explains the expected Monero-equivalent work and the assumptions behind that comparison.

## Version and deployment identity

A deployment is identified by its chain ID, contract address, runtime code including constructor immutables, verifier gateway, and program verification key. The current deployment is mainnet, with a 61-second auction and a 5% bond. See the [deployment reference](/reference/deployment/) for exact identifiers.

The contract has no owner, pause, upgrade, rescue, or parameter-change method. Replacing the guest or parameters requires a new deployment; it does not alter existing intents. Off-chain releases must retain the identity of the deployment and guest that outstanding obligations use.

## Read in order

Follow the [lifecycle](/protocol/lifecycle/), [economics](/protocol/economics/), and [security model](/security/trust-model/) for the design. Implementers should then read the [contract interface](/reference/contract/), [public values](/proofs/public-values/), and [private witness](/proofs/witness/) specifications.

## Sources

- [chainjump · SPECIFICATION.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/SPECIFICATION.md)
- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/contracts/src/EthXmrIntentSwap.sol)
- [chainjump · program/src/main.rs](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/program/src/main.rs)
- [chainjump-solver · README.md](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/README.md)
- [chainjump-website · README.md](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/README.md)

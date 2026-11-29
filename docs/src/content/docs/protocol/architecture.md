---
title: "Architecture"
description: "Components, responsibilities, and the settlement statement in Chainjump v0.5."
sidebar:
  order: 1
---

Chainjump is a bonded **ETH-to-XMR intent protocol**. Users escrow ETH, solvers compete on the XMR payment, and a proof releases the escrow to the winner.

## Components and responsibilities

| Component | Role |
| --- | --- |
| Ethereum contract | Holds ETH, runs the auction, verifies settlement, and handles expiry. |
| Solver | Prices intents, bonds bids, pays XMR, obtains proofs, and settles. |
| Monero daemon and wallet RPC | Supply block data and construct/relay payments. |
| SP1 guest and verifier | Verify the payment and RandomX computation against the intent's exact terms. |
| Proving service | Generates the proof from the solver's witness. |
| Website and read API | Prepare wallet transactions and display quotes and history. |

## Settlement proof

The proof binds the swap ID, recipient, winning amount, minimum payment height, difficulty, transaction ID, and selected output key. It verifies the payment output, transaction inclusion, links to the work block, and RandomX target.

Honest solvers reuse miners' work and perform no new mining. Fabricating commitments requires the configured [Monero-equivalent proof of work](/security/trust-model/).

## Deployment

The [mainnet deployment](/reference/deployment/) has a **61-second auction** and **5% bond**. The contract fixes the verifier gateway address, program key and auction parameters. Settlement also requires an active Groth16 verifier route at that gateway.

Continue with the [swap lifecycle](/protocol/lifecycle/) or the [proof specification](/proofs/payment/).

## Sources

- [chainjump · SPECIFICATION.md](https://github.com/chainjump/chainjump/blob/fa9ee4cb7c37ffb76eb20be6e1ce6b952c0edc50/SPECIFICATION.md)
- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/fa9ee4cb7c37ffb76eb20be6e1ce6b952c0edc50/contracts/src/EthXmrIntentSwap.sol)
- [chainjump · program/src/main.rs](https://github.com/chainjump/chainjump/blob/fa9ee4cb7c37ffb76eb20be6e1ce6b952c0edc50/program/src/main.rs)
- [chainjump-solver · README.md](https://github.com/chainjump/chainjump-solver/blob/2afa3d70efc062eda276a4b0d49ade611a851c23/README.md)
- [chainjump-website · README.md](https://github.com/chainjump/chainjump-website/blob/23a223dc3c9e26213496a2a1e9bd5a11871b8327/README.md)
- [chainjump-solver · src/ethereum.rs](https://github.com/chainjump/chainjump-solver/blob/2afa3d70efc062eda276a4b0d49ade611a851c23/src/ethereum.rs)

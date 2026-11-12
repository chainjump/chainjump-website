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

The [mainnet deployment](/reference/deployment/) has a **61-second auction** and **5% bond**. Its contract, verifier, program key, and parameters are immutable; a changed release requires a new deployment.

Continue with the [swap lifecycle](/protocol/lifecycle/) or the [proof specification](/proofs/payment/).

## Sources

- [chainjump · SPECIFICATION.md](https://github.com/chainjump/chainjump/blob/f15a5a5b7409d968e8c10b6382ae7f2ced364870/SPECIFICATION.md)
- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/f15a5a5b7409d968e8c10b6382ae7f2ced364870/contracts/src/EthXmrIntentSwap.sol)
- [chainjump · program/src/main.rs](https://github.com/chainjump/chainjump/blob/f15a5a5b7409d968e8c10b6382ae7f2ced364870/program/src/main.rs)
- [chainjump-solver · README.md](https://github.com/chainjump/chainjump-solver/blob/225aed87776c2412203645efbcc971ef72e92caf/README.md)
- [chainjump-website · README.md](https://github.com/chainjump/chainjump-website/blob/5f5bc954b7a21994d2c44b9fd7ab67c0bf161581/README.md)

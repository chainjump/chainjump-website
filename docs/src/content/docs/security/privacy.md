---
title: "Privacy and disclosure"
description: "What Ethereum observers, infrastructure operators, and provers can learn from a swap."
sidebar:
  order: 2
---

A Chainjump intent publishes a direct relationship between an Ethereum user and a Monero recipient address. It should not be treated as an anonymous bridge merely because the proof system uses zero knowledge or the destination asset is Monero.

## Public on Ethereum

Creation exposes the user, exact 95-byte recipient, ETH principal, minimum XMR, minimum payment height, difficulty, and timing terms. Bids expose solver identities and bid amounts. Settlement calldata supplies the transaction ID and selected output key; the settled event includes the swap ID and transaction ID.

These observations link an Ethereum account, a Monero recipient, a promised amount, and a selected transaction/output. Deleting live contract storage at settlement or expiry does not erase transaction calldata or historical events.

The guest's public journal includes all seven settlement fields. Zero knowledge hides private witness material beyond those outputs; it does not make the public statement private.

## Private witness and proving services

The witness contains transaction components, selected output information, the outgoing-proof tuple and shared point, miner data, inclusion paths, hashing blobs, and the RandomX key. The wallet's transaction secret key is not itself a witness field, but the witness still contains sensitive transaction relationships.

A remote prover receives the witness needed to generate the proof and may retain it. An on-chain zero-knowledge proof does not conceal that input from the service that produced it. The solver's prover whitelist is an operational trust boundary, not an encryption guarantee.

## Infrastructure and local state

Ethereum read providers can observe queries. Settlement simulations and raw transactions include sensitive calldata, so the solver restricts those operations to explicitly approved private paths. HTTPS protects transport; it does not establish a provider's mempool, builder, or searcher-sharing policy.

The solver stores signed Ethereum transactions, Monero payment metadata, proof-request recovery data, and artifacts on disk. Logs intentionally retain extensive diagnostic evidence; a remote server's error can echo sensitive data even when solver-authored fields omit credentials. Protect state, artifacts, logs, backups, wallet credentials, and requester keys accordingly.

The website keeps pending transaction tracking in browser storage. Clearing it does not cancel transactions. A shared browser profile can reveal account and transaction history recorded there.

## Recipient reuse

A fresh receiving subaddress can reduce direct address reuse and some opportunities for preparing recipient-specific data in advance. It does not hide the published subaddress, establish proof freshness or prevent all work sharing.

Protocol replay protection keys selected outputs by the **exact recipient bytes plus output key**. Understand that scope before interpreting it as a broader privacy or ownership guarantee; see [replay protection](/security/replay-protection/).

## Sources

- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/contracts/src/EthXmrIntentSwap.sol)
- [chainjump · docs/WITNESS_FORMAT.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/docs/WITNESS_FORMAT.md)
- [chainjump · SECURITY.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/SECURITY.md)
- [chainjump-solver · src/logging.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/logging.rs)
- [chainjump-solver · config/example.toml](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/config/example.toml)
- [chainjump-website · src/lib/pending-transactions.ts](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/src/lib/pending-transactions.ts)

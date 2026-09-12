---
title: "Private witness encoding"
description: "Canonical field order and length framing for the single vector read by the SP1 guest."
sidebar:
  order: 4
---

The guest reads exactly one private vector with `sp1_zkvm::io::read_vec`. `Witness::encode` and `Witness::decode` in `chainjump-protocol` define its canonical outer wire format. There is no alternate input function or preliminary raw-length syscall.

All outer integers, byte lengths, and collection counts are **little-endian**. Raw Monero components retain their own canonical serialization, including varints. Hex text is not a substitute for raw bytes.

## Field order

| # | Field | Encoding |
| --- | --- | --- |
| 1 | `swap_id` | 32 raw bytes |
| 2 | `recipient_address` | Exactly 95 ASCII bytes |
| 3 | `winning_xmr_amount` | `u64` little-endian, piconero |
| 4 | `min_payment_height` | `u64` little-endian |
| 5 | `randomx_difficulty` | `u128` little-endian |
| 6 | `payment_prefix` | `u32` byte length, then raw bytes |
| 7 | `rct_base` | `u32` byte length, then raw bytes |
| 8 | `prunable_hash` | 32 raw bytes |
| 9 | `output_index` | `u64` little-endian |
| 10 | `key_selector` | One byte: `0` primary, `1` additional |
| 11 | `shared_secret` | 32-byte compressed Edwards point |
| 12 | `c` | 32-byte canonical scalar |
| 13 | `r` | 32-byte canonical scalar |
| 14 | `miner_transaction` | `u32` byte length, then raw bytes |
| 15 | `payment_transaction_index` | `u64` little-endian |
| 16 | `miner_path` | `u32` count, then that many 32-byte hashes |
| 17 | `payment_path` | `u32` count, then that many 32-byte hashes |
| 18 | `linked_blocks` | `u32` count, then that many `u32`-length-prefixed blobs |
| 19 | `randomx_key` | Exactly 32 raw bytes |

The `shared_secret`, `c`, and `r` fields are the decoded outgoing-proof tuple. The transaction ID and selected output key are derived by the guest and are **not** separate witness fields.

## Bounds and canonicality

The complete encoded vector is accepted up to and including **100,000,000 bytes**. Empty input, larger input, incomplete declared lengths, invalid inner encodings, or any trailing byte fail decoding or verification.

There are no smaller independent byte caps on transaction components, paths, hashing blobs, or transaction-extra fields. The single outer envelope is a supported-input and framing limit, not a Monero transaction-size rule. A vector inside that limit still must satisfy every structural and semantic condition.

`linked_blocks` must contain **1–65 blobs**, representing **0–64 links**. Transaction-tree paths must have the exact shape derived from the count/index; the collection framing does not authorize arbitrary sibling counts.

## Building an integration

Construct the statement from the live award, collect and cross-check raw transaction components, select an output that alone covers the quote, derive the correct primary/additional proof, and build both tree paths. Link the payment blob to the selected work blob and encode through the protocol library.

Run the native predicate for diagnostics and compare its expected journal to the [352-byte public ABI](/proofs/public-values/). Native tests can inject a deterministic RandomX callback for focused structural testing; only the deployed guest's actual RandomX computation establishes the proof statement accepted on Ethereum.

Treat witnesses as sensitive even when they contain no wallet spending key. A remote proving service sees their contents, and the solver preserves recovery artifacts under its managed state directory.

## Sources

- [chainjump · docs/WITNESS_FORMAT.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/docs/WITNESS_FORMAT.md)
- [chainjump · crates/protocol/src/witness.rs](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/crates/protocol/src/witness.rs)
- [chainjump · program/src/main.rs](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/program/src/main.rs)
- [chainjump-solver · src/artifacts.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/artifacts.rs)

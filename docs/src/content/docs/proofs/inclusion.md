---
title: "Inclusion and block links"
description: "Monero transaction-tree membership, authenticated payment height, and the bounded path to the work block."
sidebar:
  order: 2
---

The witness contains a miner transaction, two transaction-tree paths, and between one and 65 block hashing blobs. The first blob is the payment block; the last is the work block. They may be the same blob.

## Height from the miner transaction

The miner transaction must use the supported version-2 format with tagged-key outputs, one `txin_gen` input, and null RingCT. The guest extracts its encoded height and requires:

```text
payment_height >= min_payment_height
```

The verifier derives this miner transaction's hash and authenticates it at transaction-tree leaf zero. The height is therefore bound to the same committed root as the payment. Parsing the miner transaction does not implement every coinbase consensus rule.

## Two exact transaction-tree paths

Monero's `tree_hash` structure is not Bitcoin's duplicate-last-leaf tree. Use the canonical implementation to derive sibling order and path length from the authenticated transaction count and leaf index.

The guest independently verifies:

1. Miner transaction at index **0**.
2. Payment transaction at an index **greater than 0 and less than the transaction count**.

Both roots must equal the root in the payment block's hashing blob. Every path must contain exactly the required siblings; extra or missing entries fail. Merely supplying two paths of plausible length is insufficient.

## Hashing blob layout

Every blob must be canonical and have major version **16**:

```text
varint(major_version)
varint(minor_version)
varint(timestamp)
previous_block_id[32]
nonce[4 little-endian bytes]
transaction_root[32]
varint(transaction_count)
```

These are hashing blobs, not full serialized block bodies. The parser rejects trailing bytes and noncanonical inner varints.

The link identifier for a blob is:

```text
link_id(blob) = Keccak256(varint(byte_length(blob)) || blob)
```

The next blob's previous-block field must equal that identifier. Hashing only the blob, or prefixing a fixed-width length, would produce the wrong link ID.

## Links and work

`MAX_BLOCK_LINKS = 64` permits one to 65 blobs inclusive. The guest checks every adjacency, but computes RandomX **only for the final blob**. Intermediate timestamps, heights, complete transactions, and individual proof-of-work results are not independently verified.

The link count is therefore a commitment distance, not a count of separately verified confirmations or cumulative work. The solver follows its trusted daemon's blocks and looks for a qualifying descendant within this bound. Honest solvers reuse the work miners have already done; they do not mine replacement blocks.

See [RandomX verification](/proofs/randomx/) for the final target test and [witness encoding](/proofs/witness/) for the outer framing.

## Sources

- [chainjump · crates/protocol/src/lib.rs](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/crates/protocol/src/lib.rs)
- [chainjump · crates/protocol/src/merkle.rs](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/crates/protocol/src/merkle.rs)
- [chainjump · crates/protocol/src/monero.rs](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/crates/protocol/src/monero.rs)
- [chainjump · docs/WITNESS_FORMAT.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/docs/WITNESS_FORMAT.md)

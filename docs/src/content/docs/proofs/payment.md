---
title: "Payment predicate"
description: "The exact supported recipient, transaction, outgoing proof, output derivation, and amount checks."
sidebar:
  order: 1
---

The guest proves one selected recipient output in one supported transaction. It derives the transaction ID and output key from verified transaction data, then commits them with the intent statement.

## Supported encoding

Recipients must be 95 ASCII bytes encoding a Monero **mainnet standard address or subaddress** with a valid Base58 encoding, checksum, and network prefix. Spend and view keys must be canonical, nonidentity points in the prime-order subgroup. The contract itself checks only the length at creation.

The payment representation requires canonical Monero transaction version 2, `unlock_time = 0`, RingCT type 6 (`RCTTypeBulletproofPlus`), tagged-key outputs, and exactly 16 ring members per input. The parser consumes each supplied component exactly. Transaction-extra parsing rejects ambiguous or duplicate key encodings and validates the parsed transaction public keys.

These are the guest's supported formats. An ordinary wallet accepting an address or transaction is not sufficient evidence that this fixed guest supports it.

## Transaction ID and key selection

The witness supplies the raw transaction prefix, nonprunable RingCT base, and a 32-byte prunable hash:

```text
txid = Keccak256(
  Keccak256(payment_prefix) || Keccak256(rct_base) || prunable_hash
)
```

The concatenation uses raw 32-byte hashes. Do not hash their ASCII hex, reverse the bytes, or substitute SHA3-256 for Keccak-256.

The selected output index must exist. `key_selector = 0` selects the primary transaction key; `1` selects the additional key associated with that exact output index. The selected transaction key and shared proof point must be nonidentity prime-order points.

## Swap-bound OutProofV2

Let `R` be the selected transaction public key, `A` the recipient view key, `B` its spend key, `D` the supplied shared point, and `G` the standard Edwards base point. The scalar encodings `c` and `r` must be canonical.

```text
message = ASCII("ETH-XMR-SWAP/1:") || lowercase_hex(swap_id)
m = Keccak256(raw_txid || message)
proof_base = G for standard addresses; B for subaddresses
X = cR + r·proof_base
Y = cD + rA
```

The challenge must equal `hash_to_scalar` of the ordered concatenation `m`, compressed `D`, compressed `X`, compressed `Y`, `Keccak256("TXPROOF_V2")`, compressed `R`, compressed `A`, and the spend field. That final field is 32 zero bytes for standard addresses or compressed `B` for subaddresses. The swap hex is exactly 64 lowercase characters with no `0x` prefix.

The witness contains the decoded binary tuple, not the textual Base58 `OutProofV2` envelope.

## Selected output and amount

The guest computes `derivation = compress(8D)` and appends the canonical varint output index. Hashing that data to a scalar gives `s`. It checks the selected output key equals `B + sG`, its transparent amount field is zero, and its view tag matches the first byte of the `view_tag` domain hash.

It unmasks the eight encrypted amount bytes with the `amount` domain hash of `s`, decodes little-endian `uint64`, and requires the amount to be **at least the winning quote**. It then reconstructs the RingCT commitment using the `commitment_mask` domain hash and the standard commitment base `H`.

One selected output must meet the whole quote. Several smaller outputs are not summed. Unrelated change outputs are permitted.

The guest parses the transaction representation and verifies the selected output; it does not verify input ring signatures, range proofs, balance, or key-image state. `unlock_time = 0` also does not remove ordinary Monero output maturity. The [security reference](/security/trust-model/) explains the work-based security argument and its assumptions.

## Sources

- [chainjump · crates/protocol/src/monero.rs](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/crates/protocol/src/monero.rs)
- [chainjump · crates/protocol/src/witness.rs](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/crates/protocol/src/witness.rs)
- [chainjump · SPECIFICATION.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/SPECIFICATION.md)

---
title: "Public values and proof ABI"
description: "The exact 352-byte settlement journal and SP1 proof route."
sidebar:
  order: 5
---

The guest commits exactly **352 bytes** using standard `abi.encode` of:

```text
(bytes32 swap_id,
 bytes recipient_address_ascii,
 uint64 winning_xmr_amount,
 uint64 min_payment_height,
 uint128 randomx_difficulty,
 bytes32 txid,
 bytes32 output_key)
```

Amounts are piconero. Integers occupy big-endian padded words; recipient bytes preserve the exact address text. This is not packed encoding.

## Byte layout

| Byte offset | Size | Content |
| --- | --- | --- |
| 0 | 32 | Swap ID |
| 32 | 32 | Dynamic recipient offset, value `224` (`0xe0`) |
| 64 | 32 | Winning amount, left-zero-padded `uint64` |
| 96 | 32 | Minimum height, left-zero-padded `uint64` |
| 128 | 32 | Difficulty, left-zero-padded `uint128` |
| 160 | 32 | Transaction ID |
| 192 | 32 | Selected output key |
| 224 | 32 | Recipient byte length, value `95` |
| 256 | 95 | Exact recipient ASCII bytes |
| 351 | 1 | Zero padding |

No outer length or trailing extension is allowed. The contract reconstructs the first five fields from the live swap; the proof binds the supplied `txid` and `outputKey` to guest-derived values.

## Contract verification

The EVM proof must start with **`0x4388a21c`**, the SP1 v6.1.0 Groth16 route, and pass:

```solidity
verifyProof(PROGRAM_VKEY, publicValues, proof)
```

Rejection becomes `ProofVerificationFailed`. Use the adapter's validated EVM conversion; an SDK bundle is not itself the `proof` argument.

## Release identity

| Identity | Value |
| --- | --- |
| Parent ELF size | 265,464 bytes |
| ELF SHA-256 | `32c40b4af7818afbe7d4be7c95b4814ee86b816bf065179c8eb53c12c08f2ec2` |
| EVM program key | `0x006945b62356b350b569ca073dd722f3987c09f7aa0210aceb8bf592458d0796` |
| Succinct network VK hash | `0x34a2db1155acd42d2d3940e75d722f3943e04fbd280842b35717eb24458d0796` |

These hashes identify different objects/representations. The SDK/guest version is **6.10.0**; the verifier route is **6.1.0**. Derive the program key from the complete parent ELF. See [deployment](/reference/deployment/) and [build instructions](/developers/build-and-test/).

The current guest has a fulfilled proof with local, gateway and production-settlement fork verification recorded on 2026-11-12. September proofs cover a different guest and cannot satisfy this release gate.

## Sources

- [chainjump · crates/protocol/src/witness.rs](https://github.com/chainjump/chainjump/blob/fa9ee4cb7c37ffb76eb20be6e1ce6b952c0edc50/crates/protocol/src/witness.rs)
- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/fa9ee4cb7c37ffb76eb20be6e1ce6b952c0edc50/contracts/src/EthXmrIntentSwap.sol)
- [chainjump · artifacts/MANIFEST.json](https://github.com/chainjump/chainjump/blob/fa9ee4cb7c37ffb76eb20be6e1ce6b952c0edc50/artifacts/MANIFEST.json)
- [chainjump · docs/WITNESS_FORMAT.md](https://github.com/chainjump/chainjump/blob/fa9ee4cb7c37ffb76eb20be6e1ce6b952c0edc50/docs/WITNESS_FORMAT.md)

- [chainjump · evidence/sp1-6.10.0-network-proof/README.md](https://github.com/chainjump/chainjump/blob/fa9ee4cb7c37ffb76eb20be6e1ce6b952c0edc50/evidence/sp1-6.10.0-network-proof/README.md)

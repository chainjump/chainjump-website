---
title: "Public values and proof ABI"
description: "The exact 352-byte settlement journal and SP1 proof route."
sidebar:
  order: 5
---

A successful guest commits exactly **352 bytes** using standard Solidity ABI encoding of this ordered tuple:

```text
(bytes32 swap_id,
 bytes recipient_address_ascii,
 uint64 winning_xmr_amount,
 uint64 min_payment_height,
 uint128 randomx_difficulty,
 bytes32 txid,
 bytes32 output_key)
```

This is `abi.encode`, not packed encoding. Public ABI integers are big-endian 32-byte words, unlike the little-endian private witness fields.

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

There is no leading outer length or trailing extension. The guest derives the last two tuple fields from the selected payment output. The contract reconstructs the first five from the live swap and appends the caller's `txid` and `outputKey` arguments.

## Contract verification

Settlement requires the proof byte string to be at least four bytes long and start with **`0x4388a21c`**, the fixed SP1 v6.1.0 Groth16 route selector. It then invokes the immutable gateway:

```solidity
verifyProof(PROGRAM_VKEY, publicValues, proof)
```

Gateway rejection is exposed by the swap contract as `ProofVerificationFailed`. A proof for a different program key, amount, recipient, swap, transaction, or output cannot be substituted for the reconstructed statement.

The four-byte precheck does not by itself validate a proof. Likewise, a downloaded SDK proof bundle is not automatically the EVM `proof` argument. Use the SP1 adapter's validated EVM conversion and verify the exact journal before submission.

## Release identity

The current parent ELF is 421,160 bytes with SHA-256 `69bf56208584b9c9ae04468c51211c8adc3aae309060c256b0cae498324c67b6`. Its EVM program key is `0x001b23c8e36754d79a501db878ef6c9e79ed97901e108b243d3564550a0bee1d`.

The Succinct network's native verification-key hash uses a different representation: `0x0d91e47159d535e64a03b70f0ef6c9e74f6cbc8078422c907a6ac8aa0a0bee1d`.

The SP1 SDK/guest version **6.3.1** and the verifier circuit route **6.1.0** identify different layers and are intentionally both present in this release. Derive the key from the complete Chainjump guest ELF; neither the ELF SHA-256 nor the standalone RandomX guest key is the settlement program key.

See [deployment](/reference/deployment/) for the immutable gateway and [build and test](/developers/build-and-test/) for recorded proof evidence and reproduction.

## Sources

- [chainjump · crates/protocol/src/witness.rs](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/crates/protocol/src/witness.rs)
- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/contracts/src/EthXmrIntentSwap.sol)
- [chainjump · artifacts/MANIFEST.json](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/artifacts/MANIFEST.json)
- [chainjump · docs/WITNESS_FORMAT.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/docs/WITNESS_FORMAT.md)

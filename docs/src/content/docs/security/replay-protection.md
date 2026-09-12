---
title: "Replay protection"
description: "Swap binding, transaction nullifiers, recipient/output nullifiers, and the limits of their scope."
sidebar:
  order: 3
---

Replay protection combines a unique intent domain, an outgoing proof bound to that intent, and two settlement markers. All markers belong to one contract deployment.

## Intent and outgoing-proof binding

The contract generates each swap ID as:

```solidity
keccak256(abi.encode(block.chainid, address(this), ++intentCounter))
```

The guest verifies a Monero outgoing-payment proof over the exact message:

```text
ETH-XMR-SWAP/1:<64 lowercase hexadecimal digits of swap_id, without 0x>
```

The public journal binds the swap ID and the live award's recipient, amount, minimum height, and difficulty. A proof for different terms does not verify against a newly reconstructed journal.

## Transaction marker

Successful settlement sets `usedTxid[txid] = true`. The same transaction ID cannot settle any other swap in that deployment, even if another output in that transaction pays another user. A conforming solver therefore uses distinct payment transactions for distinct protocol swaps.

This is global within that contract, independent of which recipient or caller appears in the attempted second settlement.

## Recipient/output marker

The second marker uses:

```solidity
bytes32 nullifier = keccak256(abi.encode(recipientAddress, outputKey));
usedOutputKey[nullifier] = true;
```

Despite its name, the mapping is keyed by this **hash of the recipient/output pair**, not the raw output key. Encoding is standard ABI with dynamic recipient bytes, not `abi.encodePacked`.

This prevents reuse of an already consumed selected output key for the same exact recipient, even under a different transaction ID. Including the recipient in the key avoids globally consuming another recipient's pair merely because an output key coincides.

## Scope and non-guarantees

They do not track every output in a transaction, ordinary external Monero payments, unrelated recipient/output pairs, or work blocks. They are not shared across contract deployments.

A failed settlement consumes no marker: any verifier or ETH-transfer failure reverts the complete transaction. Expiry also consumes neither marker. There is no separate output reservation before successful settlement.

Distinct payments with distinct transaction IDs and recipient/output pairs may share qualifying work. Preventing transaction/output replay does not make that work independent per intent. See [RandomX verification](/proofs/randomx/) and [economics](/protocol/economics/).

## Sources

- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/contracts/src/EthXmrIntentSwap.sol)
- [chainjump · crates/protocol/src/monero.rs](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/crates/protocol/src/monero.rs)
- [chainjump · SECURITY.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/SECURITY.md)
- [chainjump · SPECIFICATION.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/SPECIFICATION.md)

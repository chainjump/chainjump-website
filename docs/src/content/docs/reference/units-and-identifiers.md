---
title: "Units and identifiers"
description: "Base units, bounds, timestamps, hash encodings, and similarly named values that must not be confused."
sidebar:
  order: 4
---

Use exact integer arithmetic for protocol values. Binary encodings and human-readable decimals belong at different boundaries.

## Monetary and timing units

| Value | Unit and representation |
| --- | --- |
| ETH principal and bond | Wei, `uint256`; 1 ETH = `10^18` wei |
| XMR minimum and bid | Piconero, `uint64`; 1 XMR = `10^12` piconero |
| Maximum representable XMR quote | `18,446,744.073709551615` XMR (`2^64 − 1` piconero) |
| Proof-network configured amounts | PROVE nominal decimals; 1 PROVE = `10^18` base units |
| Ethereum gas price settings | Exact gwei decimals; 1 gwei = `10^9` wei |
| Bond rate | Basis points; `10,000` bps = 100% |
| Contract timestamps | Unix seconds derived from Ethereum block timestamps |
| Settlement-window argument | Whole seconds, `uint32`; deployed range 3,600–86,400 |
| Minimum payment height | Block height, positive `uint64` |
| RandomX difficulty | Positive `uint128`, dimensionless target parameter |
| Artifact storage threshold | MiB, each `1,048,576` bytes |

For example, `0.003 XMR = 3,000,000,000` piconero and a 5% bond on `0.01 ETH` is `0.0005 ETH`, before gas. Floors apply in base units, not display-rounded decimals.

The solver TOML configuration uses **quoted nominal token decimals**, not unquoted floating-point values or base-unit counts. ETH/PROVE allow up to 18 fractional digits, XMR up to 12, and gwei up to nine. The per-billion-PGU PROVE setting has effective precision of nine decimals because each PGU must resolve to a whole base unit.

## Identifier map

| Identifier | Construction or scope |
| --- | --- |
| Swap ID | Keccak-256 of standard ABI `(chain ID, contract address, incremented counter)` |
| Monero transaction ID | Raw 32-byte pruned transaction hash; conventional hex at display boundaries |
| Output key | Raw 32-byte selected one-time transaction output key |
| Output nullifier | Keccak-256 of standard ABI `(exact recipient bytes, output key)` |
| Block link ID | Keccak-256 of canonical varint byte length followed by the hashing blob |
| ELF SHA-256 | Digest of the guest executable file; not its program verification key |
| EVM program key | SP1 key commitment accepted by the Ethereum gateway |
| Network VK hash | Succinct network representation; distinct from the EVM program-key encoding |
| Runtime code hash | Keccak-256 of deployed bytecode including constructor immutables |
| Ethereum transaction hash | Hash of the signed Ethereum transaction, separate from the Monero txid |
| Proof request ID | Network-side proof request identity; not a swap ID or transaction hash |

## Encoding boundaries

The private witness uses little-endian outer integers. The public journal uses standard Solidity ABI with big-endian padded words. Inner Monero varints must be canonical. RandomX's 32-byte output is interpreted little-endian for the difficulty comparison.

Preserve the exact 95 recipient ASCII bytes. The outgoing-proof message uses 64 lowercase swap-ID hex digits **without** `0x`. Hash inputs use raw bytes unless the specification explicitly calls for ASCII. Keccak-256 and standardized SHA3-256 are not interchangeable.

## Sources

- [chainjump · docs/WITNESS_FORMAT.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/docs/WITNESS_FORMAT.md)
- [chainjump · crates/protocol/src/difficulty.rs](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/crates/protocol/src/difficulty.rs)
- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/contracts/src/EthXmrIntentSwap.sol)
- [chainjump-solver · src/config.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/config.rs)
- [chainjump-website · src/lib/amounts.ts](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/src/lib/amounts.ts)

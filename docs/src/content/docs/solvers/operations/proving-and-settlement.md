---
title: "Proving and settlement"
description: "Paid SP1 requests, durable ambiguity handling, proof validation, and exact Ethereum settlement recovery."
sidebar:
  order: 3
---

After payment confirmation, the solver builds a canonical witness and obtains an SP1 proof for the reviewed parent guest.

## Program and cost bounds

| Limit | Value |
| --- | --- |
| Cycles per request | 8 billion |
| PGU per request | 10 billion |
| Paid attempts per swap | At most three |
| Example maximum request cost | 12 PROVE |
| Example requester cushion | 12 PROVE |

Worst-case cost includes the base fee plus the full PGU limit at the configured price cap. Both price and total-cost caps must pass. The per-PGU price must resolve to whole base units and match the network tick. Example caps are not market quotes.

Use a reviewed, nonempty, duplicate-free prover whitelist. Existing signed requests retain their original list. `SP1_CIRCUIT_MODE=dev` is rejected.

## Persist before invoking

The exact signed request and identity are persisted before invocation; a lost response is treated as ambiguous. Recovery reconciles requester history, domain, nonce, timestamps, and candidates. Where permitted, it resends identical bytes after 30 seconds.

Replacing a potentially invoked attempt waits for its deadline and retains its paid-attempt count. An unchanged nonce or empty history does not prove it was unused. A late valid proof can still be accepted while newer requests remain tracked. Relevant ambiguity pauses fresh bids while committed recovery continues.

## Validate proof material

Downloads and decoding are bounded to **8 MiB**. Acceptance requires the exact **352-byte journal**, program identity, local Groth16 verification, and EVM selector. Unusable or invalid artifacts remain unaccepted and retry with durable quick-then-slow backoff. A stalled candidate can permit a replacement within the three-paid-attempt cap; a valid earlier candidate can still recover while that replacement is ambiguous. Request-specific downloads survive interruption between final artifact writes and the durable proof-ready transition.

## Submit settlement

The solver refreshes the award, deadline, and replay markers; privately simulates; then signs and persists the transaction before broadcast. It confirms the expected successful event at configured depth. Timeouts recover the same bytes; there is no fee replacement or cancellation.

Settlement pays the stored winner and must precede the deadline. Afterwards, continue reconciling ambiguous payments and paid requests through [recovery](/solvers/operations/recovery/).

## Sources

- [chainjump-solver · crates/sp1/src/prover.rs](https://github.com/chainjump/chainjump-solver/blob/a7b494613166dbca2b5bc91010bc4b9c7f7fcc48/crates/sp1/src/prover.rs)
- [chainjump-solver · crates/sp1/src/proof_network.rs](https://github.com/chainjump/chainjump-solver/blob/a7b494613166dbca2b5bc91010bc4b9c7f7fcc48/crates/sp1/src/proof_network.rs)
- [chainjump-solver · src/proof.rs](https://github.com/chainjump/chainjump-solver/blob/a7b494613166dbca2b5bc91010bc4b9c7f7fcc48/src/proof.rs)
- [chainjump-solver · src/proof_wire.rs](https://github.com/chainjump/chainjump-solver/blob/a7b494613166dbca2b5bc91010bc4b9c7f7fcc48/src/proof_wire.rs)
- [chainjump-solver · src/workflow.rs](https://github.com/chainjump/chainjump-solver/blob/a7b494613166dbca2b5bc91010bc4b9c7f7fcc48/src/workflow.rs)
- [chainjump-solver · config/example.toml](https://github.com/chainjump/chainjump-solver/blob/a7b494613166dbca2b5bc91010bc4b9c7f7fcc48/config/example.toml)

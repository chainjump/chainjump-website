---
title: "Proving and settlement"
description: "Paid SP1 requests, durable ambiguity handling, proof validation, and exact Ethereum settlement recovery."
sidebar:
  order: 3
---

After confirming the payment and finding qualifying work, the solver writes a canonical witness under its managed artifact directory. The SP1 adapter submits it to the configured proving network, validates returned proof material, and prepares Ethereum settlement.

## Program and cost bounds

The adapter requires the reviewed parent guest and program identity. `SP1_CIRCUIT_MODE=dev` is rejected. The request uses a fixed **8-billion cycle limit** and **10-billion PGU limit**, with at most **three paid attempts per swap**.

A request's worst-case PROVE charge combines the quoted base fee with the PGU limit times the configured per-PGU cap. Both the price cap and total-cost cap must pass. The per-billion-PGU setting must convert exactly to integer base units per PGU and align with the network tick.

The example caps each request at 12 PROVE and reserves another 12 PROVE as requester cushion. These are example limits, not price quotes. A suggested RPC maximum above the operator's chosen cap does not automatically increase that cap. Advisory market-price age can produce a warning while hard limits remain enforced.

Every new signed request includes a reviewed, nonempty, duplicate-free whitelist of prover identities. Existing signed requests retain their original whitelist during recovery. Availability and witness confidentiality depend on those services.

## Persist before invoking

The solver durably records the exact signed request protobuf and its identity before a network invocation can occur. It marks the request potentially invoked before submitting it, so an interrupted response is treated as ambiguous rather than as an unused nonce.

Recovery reconciles requester history, program and witness domain, nonce, timestamps, and known candidates. An unchanged nonce or empty request history is not proof that invocation never happened. When the permitted conditions hold, recovery may resend the same bytes after 30 seconds. It must not silently create a new paid identity just because a response was lost.

Replacing a potentially invoked ambiguous attempt waits for its original deadline and preserves the paid-attempt count. A request prepared but definitely never invoked can be retired without spending that quota. A valid late proof from an older attempt can still win; unresolved newer attempts remain tracked. Fresh bidding pauses on relevant ambiguity while existing commitments continue recovery.

## Validate downloaded proof material

The implementation bounds proof bodies and decoding to 8 MiB and separates network/download and decoding timeouts. It checks the exact 352-byte journal, reviewed program identity, local Groth16 verification, and required EVM selector before treating a proof as ready.

A malformed completed body requires two identical SHA-256 observations before being classified as persistently invalid. A decoded proof with an invalid journal or failed cryptographic verification is rejected immediately. Retry delays are bounded and continue only within the applicable deadlines. A network status string alone cannot authorize payout submission.

## Submit settlement

The solver refreshes live award and timing state, checks replay markers, simulates through an approved private endpoint, reserves its nonce, signs, and durably stores the exact Ethereum transaction before broadcast. The contract pays the stored winner, regardless of who calls `settle`.

Private submission acknowledgement is not completion. The solver requires the correct successful receipt/event and configured canonical depth. Timeouts and uncertain broadcast results recover the same signed bytes. There is no fee replacement or cancellation path.

If proof generation or settlement misses the contract deadline, a late proof cannot settle. Expiry exposes the winning bond to the user. Continue reconciling payments and requests after the Ethereum outcome; [recovery](/solvers/operations/recovery/) describes why terminal state does not always end local obligations.

## Sources

- [chainjump-solver · crates/sp1/src/prover.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/crates/sp1/src/prover.rs)
- [chainjump-solver · crates/sp1/src/proof_network.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/crates/sp1/src/proof_network.rs)
- [chainjump-solver · src/proof.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/proof.rs)
- [chainjump-solver · src/proof_wire.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/proof_wire.rs)
- [chainjump-solver · src/workflow.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/workflow.rs)
- [chainjump-solver · config/example.toml](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/config/example.toml)

---
title: "RandomX and work security"
description: "How honest solvers reuse miners’ work and how the guest verifies a configured RandomX target."
sidebar:
  order: 3
---

Chainjump reuses Monero miners' proof of work. **An honest solver does no new mining:** it observes its payment in Monero, finds a qualifying existing block, and proves the required payment and work checks. It still incurs witness construction and SP1 proof-generation costs.

A solver fabricating payment and block data must supply a RandomX result meeting the target for a work blob that commits to that data. Changing committed transaction data changes the hashing input; an existing work result is not automatically valid for the changed commitment.

## Full computation inside SP1

The deployed parent guest calls `randomx_sp1::hash` once, after structural verification succeeds. It does not accept a host-supplied hash or a native-test callback as proof of work.

The pinned implementation runs RandomX in light mode: it constructs the complete **256 MiB Argon2d cache**, derives requested dataset items, and executes the memory, AES, scratchpad, integer, and floating-point operations used by the RandomX VM. Light mode changes how dataset items are obtained; it does not skip the work needed to verify the hash.

The current dependency is `randomx-sp1` **v0.1.1**, including its superscalar high-multiply correction. Standalone RandomX program artifacts have their own identities; Chainjump settlement requires the verification key of the complete Chainjump parent guest.

## Difficulty equation

Let `h` be the RandomX output interpreted as an unsigned **little-endian 256-bit integer** and `D` the positive `uint128` intent difficulty. Acceptance is:

```text
h × D <= 2^256 − 1
```

The implementation uses nontruncating arithmetic. A wrapping 256-bit multiplication would weaken the check and is not equivalent.

For a uniformly distributed hash and fixed key/input search domain, success probability per trial is `(floor((2^256 − 1) / D) + 1) / 2^256`, approximately `1 / D`. This is the statistical model behind comparing the numeric target to Monero mining difficulty; it is not a measured attack-cost guarantee.

## Finding a qualifying block

If the intent threshold is no greater than the observed network difficulty, an honestly mined block under the same applicable RandomX computation already meets that lower threshold. A higher threshold may require waiting for a fortuitously stronger block, within the maximum 64-link distance.

The website's multiplier fixes a threshold when the intent is created; it does not float with later network difficulty. The solver models candidate blocks, time reserves, and qualification probability before bidding. See [pricing and admission](/solvers/operations/pricing-and-admission/).

## Scope of the security argument

The witness supplies a **32-byte RandomX key**, and key selection does not change the difficulty equation. Under the protocol's RandomX hardness assumption, meeting difficulty `D` requires approximately `D` trials on average. At `D = m × D_network`, this is the expected search effort for `m` Monero blocks at that network difficulty. It does not require exactly that many trials: mining is probabilistic. The key is not checked against a Monero epoch seed; the work comparison assumes no practical shortcut from choosing it.

Qualifying work can cover multiple distinct payments; thresholds are not summed across swaps. The contract enforces transaction/output replay markers, not independent work for every swap or an aggregate value-to-work bound. The [security model](/security/trust-model/) sets out these qualifications.

## Sources

- [chainjump · program/src/main.rs](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/program/src/main.rs)
- [chainjump · crates/protocol/src/difficulty.rs](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/crates/protocol/src/difficulty.rs)
- [chainjump · crates/protocol/src/lib.rs](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/crates/protocol/src/lib.rs)
- [chainjump · SECURITY.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/SECURITY.md)
- [randomx-sp1 · README.md](https://github.com/chainjump/randomx-sp1/blob/957851b4b16a961c350cb45dab11f5409bcda407/README.md)
- [randomx-sp1 · randomx-sp1/src/lib.rs](https://github.com/chainjump/randomx-sp1/blob/957851b4b16a961c350cb45dab11f5409bcda407/randomx-sp1/src/lib.rs)

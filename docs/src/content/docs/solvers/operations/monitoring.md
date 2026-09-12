---
title: "Monitoring and maintenance"
description: "Observe deadlines, balances, provider health, recovery state, and protected operational evidence."
sidebar:
  order: 5
---

Monitor progress of committed obligations before optimizing fresh bid volume. An idle auction scanner can be healthy while a stuck payment, proof request, or Ethereum nonce needs immediate attention.

## Operational signals

| Area | Observe | Why it matters |
| --- | --- | --- |
| Swaps | Phase age, nearest deadlines, award/payment/settlement progress | A bounded recovery path must still fit the immutable deadline. |
| Ethereum | Eligible providers, exact-block attestation, clock skew, receipt age, pending nonces | Stale reads or private inclusion failures can stop admission or block obligations. |
| Monero | Wallet refresh, trusted daemon sync, payment visibility, frozen inputs, mature output inventory | Balance alone does not prove a fresh payment can be reserved. |
| Proofs | Request identity/status, ambiguity, paid-attempt count, requester balance, remaining budget | Missing responses can leave paid work unresolved. |
| Risk | Recovery-only conditions, unacknowledged bond losses, active exposure | Admission may be halted while recovery continues. |
| Storage | Free bytes, artifact usage, state write errors, log growth | Durability failures can require a process stop. |

These are operational observations from logs/state; the repository does not promise a separate Prometheus endpoint or hosted dashboard.

## Logging

The example uses `debug` level, JSON encoding, synchronous stderr output, and an append-mode file. Structured events record decisions, phases, amounts, block/transaction identifiers, provider selection, and request progress. Higher log volume has real I/O and disk costs.

Solver-authored fields omit private keys, passwords, authentication headers, proof resource URLs, and configured RPC URLs. Remote error messages and malformed response bodies can nevertheless echo credentials or transaction material. Accepted diagnostic response bodies can be as large as 32 MiB. Treat logs as sensitive incident evidence.

`logging.redact_urls` defaults to `false` in the example. Setting it to `true` removes complete HTTP(S) locators from diagnostics, but cannot remove secrets outside such locators. The log file must be regular and owner-only; symlinks or group/world-accessible files are rejected.

The solver does not rotate or delete logs. Use external rotation with a process restart so its append handle reopens, and monitor the volume's free space.

## State and artifacts

The state file is deployment/signer-bound JSON, with a 16 MiB state envelope. Its sibling `<state-file>.artifacts/` directory holds deterministic per-swap witnesses, proof files, partial files, and request recovery copies. Configurations, secrets, the guest ELF, and logs must stay outside that managed directory.

The example's artifact admission threshold is **1,024 MiB**. Reaching it stops new bids, not committed recovery. Terminal cleanup must finish deleting owned files and syncing directory entries before the record leaves scheduling. Unknown files are not garbage-collected as if they were safe to erase.

## Routine maintenance

Stop the runner before inspecting through another CLI, editing configuration, rotating identities, or changing a release. Keep secure backups of the state, managed artifacts, wallet data, and secrets under the same single-owner discipline. A backup must not become a second active solver.

Drain outstanding obligations before moving to another contract or guest release. Review private providers' revert-inclusion and confidentiality behavior, prover whitelist availability, time synchronization, output inventory, and fee/proof caps when conditions change. A historical successful proof or low fee is not a promise of current availability or cost.

On a loss, preserve the evidence, determine the cause, and use the explicit loss acknowledgement only after investigation. See [recovery](/solvers/operations/recovery/).

## Sources

- [chainjump-solver · src/logging.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/logging.rs)
- [chainjump-solver · src/state.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/state.rs)
- [chainjump-solver · src/artifacts.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/artifacts.rs)
- [chainjump-solver · config/example.toml](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/config/example.toml)
- [chainjump-solver · docs/OPERATIONS.md](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/docs/OPERATIONS.md)

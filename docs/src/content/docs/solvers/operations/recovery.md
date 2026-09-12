---
title: "Recovery and manual commands"
description: "Durable phases, halted admission, exact-transaction recovery, and the supported command surface."
sidebar:
  order: 4
---

Restart with the **same deployment, identities, configuration domain, and durable state**. The solver is designed to resume obligations from recorded signed transactions and payment/proof metadata. Do not clear state, run a second owner, or create replacement payments to bypass ambiguity.

## Phases and operating modes

The durable workflow passes through payment preparation, bid broadcast and confirmation, award, payment relay and confirmation, witness construction, proof submission/request/readiness, settlement broadcast, and terminal outcomes. Some interrupted phases need reconciliation before advancing.

Normal mode admits new work. Recovery-only conditions pause fresh bidding while committed work continues; recoverable conditions can clear as progress is established. A recorded bond loss separately halts fresh bidding until every investigated loss is explicitly acknowledged. Invalid state, nonce invariants, exhausted durability failures, or worker panics can stop the process.

Restore infrastructure first, preserve logs and artifacts, and identify the exact phase and transaction/request identities before intervening.

## Ethereum ambiguity

The solver persists exact signed bytes before sending them. A network error after a write can still mean the transaction was accepted. Recovery checks canonical receipts through the read providers and can rebroadcast identical bytes through the approved private paths.

`nonce too low`, a null receipt, or an acknowledgement is not independently enough to declare success or replace a transaction. There is no same-nonce fee bump or cancellation. Private providers must include otherwise valid reverting transactions so a canonical receipt can resolve the nonce.

## Terminal Monero payments

A settled or expired Ethereum swap can still have a Monero payment whose relay outcome is uncertain. Absence from currently queried nodes does not prove a signed transaction cannot later be rebroadcast by another peer. Keep the reservation and use the normal inspection/recovery path first.

Exceptional abandonment requires the runner stopped, the exact stored payment txid, current absence checks, unspent input checks, and an explicit delayed-rebroadcast risk acknowledgement. The implementation persists the wallet-thaw operation before releasing the state reservation. This is an operator decision accepting a residual risk, not proof the payment was never sent.

## Command reference

All commands take `--config path/to/solver.toml` before the subcommand. Stop `run` before manual commands, including diagnostics. `SWAP_ID`, `PAYMENT_TXID`, and `REQUEST_ID` below are placeholders for the exact recorded identifiers.

| `chainjump-solver` command | Effect |
| --- | --- |
| `check-config` | Validate configuration without network access. |
| `run` | Discover and execute the continuous workflow; can spend funds. |
| `status SWAP_ID` | Inspect the recorded swap. |
| `preflight SWAP_ID BID_XMR` | Run mandatory checks without bidding; amount is nominal XMR. |
| `bid SWAP_ID BID_XMR` | Resume an already signed bid; fresh manual bids are prohibited. |
| `confirm-award SWAP_ID` | Reconcile the winner and confirmation depth. |
| `prepare-payment SWAP_ID` | Revalidate the payment reserved before bidding. |
| `relay-payment SWAP_ID` | Relay the exact prepared payment. |
| `confirm-payment SWAP_ID` | Reconcile payment inclusion and wallet/daemon data. |
| `build-witness SWAP_ID` | Build the canonical witness at its managed path. |
| `settle SWAP_ID` | Sign/recover, broadcast, and confirm settlement. |
| `resume-bidding --acknowledge-loss SWAP_ID` | Acknowledge an investigated bond loss; all losses must be acknowledged. |
| `recover-terminal-payment SWAP_ID` | Inspect and recover a terminal payment. |
| `recover-terminal-payment SWAP_ID --abandon PAYMENT_TXID --acknowledge-delayed-rebroadcast-risk` | Explicit exceptional abandonment after the enforced checks. |

| `chainjump-prover` command | Effect |
| --- | --- |
| `account` | Inspect the configured requester through the network. |
| `submit SWAP_ID` | Submit/reconcile proof work; can incur a paid request. |
| `resume SWAP_ID` | Continue proof recovery; can make allowed paid attempts. |
| `adopt-request SWAP_ID REQUEST_ID` | Associate an existing request after domain checks; does not create a new request. |

Do not use `run --deployment-test-hold-after-bid` in production operation. It is a harness control that deliberately pauses after bid confirmation.

## Durable storage failures

State replacement uses file and directory `fsync`, including parent creation and rename recovery. Exhausting three post-rename directory-sync retries poisons further state access and stops the process, preserving the newer in-memory snapshot so stale state cannot overwrite it.

Repair the filesystem or service conditions before restarting. Unknown artifact files are not automatically deleted. Never restore an old backup over newer active state without reconciling transactions and payments that may already have escaped.

## Sources

- [chainjump-solver · crates/sp1/src/main.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/crates/sp1/src/main.rs)
- [chainjump-solver · crates/sp1/src/bin/prover.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/crates/sp1/src/bin/prover.rs)
- [chainjump-solver · src/state.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/state.rs)
- [chainjump-solver · src/workflow.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/workflow.rs)
- [chainjump-solver · src/runner.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/runner.rs)
- [chainjump-solver · docs/OPERATIONS.md](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/docs/OPERATIONS.md)

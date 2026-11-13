---
title: "Recovery and manual commands"
description: "Durable phases, halted admission, exact-transaction recovery, and the supported command surface."
sidebar:
  order: 4
---

Restart with the **same deployment, identities, guest, and durable state**. Restore infrastructure and inspect the recorded phase before intervening. Do not clear state or run another owner.

## Operating modes

| Condition | Response |
| --- | --- |
| Recovery-only mode | Fresh bids pause; committed work continues and may clear the condition. |
| Recorded bond loss | Investigate and acknowledge every loss before resuming bids. |
| Primary Monero failure | Keep committed recovery running through qualified relays; repair the primary and explicitly acknowledge the persistent halt. |
| Invalid state, nonce invariant, durability failure, or worker panic | Repair the cause before restarting. |

## Ethereum ambiguity

Check canonical receipts and rebroadcast the exact persisted signed bytes through approved private paths. A null receipt, `nonce too low`, or acknowledgement alone does not resolve the transaction. There is no same-nonce fee bump or cancellation; providers must include valid reverting transactions.

## Terminal Monero payments

Ethereum completion does not resolve a possibly relayed Monero payment. Keep its reservation and use normal recovery first.

Exceptional abandonment requires a stopped runner, the exact stored txid, current absence and unspent-input checks, and explicit acceptance of delayed-rebroadcast risk. The solver persists thawing before releasing the reservation.

## Command reference

Pass `--config path/to/solver.toml` before each subcommand. Stop `run` before manual commands, including diagnostics. Replace the uppercase identifiers with recorded values.

| `chainjump-solver` command | Effect |
| --- | --- |
| `check-config` | Validate configuration without network access. |
| `init-state` | Initialize a fresh state directory once; refuses to replace an existing checkpoint. Never run it during restart or recovery. |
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
| `resume-bidding --acknowledge-monero-rpc-failure` | Acknowledge an investigated and repaired primary-daemon incident. Other independent halts remain in effect. |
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

State replacement uses file and directory `fsync`. Three exhausted post-rename directory-sync retries poison further access and stop the process. Repair storage first; preserve newer state and unknown artifacts. Reconcile external transactions before restoring any older backup.

## Sources

- [chainjump-solver · crates/sp1/src/main.rs](https://github.com/chainjump/chainjump-solver/blob/a7b494613166dbca2b5bc91010bc4b9c7f7fcc48/crates/sp1/src/main.rs)
- [chainjump-solver · crates/sp1/src/bin/prover.rs](https://github.com/chainjump/chainjump-solver/blob/a7b494613166dbca2b5bc91010bc4b9c7f7fcc48/crates/sp1/src/bin/prover.rs)
- [chainjump-solver · src/state.rs](https://github.com/chainjump/chainjump-solver/blob/a7b494613166dbca2b5bc91010bc4b9c7f7fcc48/src/state.rs)
- [chainjump-solver · src/workflow.rs](https://github.com/chainjump/chainjump-solver/blob/a7b494613166dbca2b5bc91010bc4b9c7f7fcc48/src/workflow.rs)
- [chainjump-solver · src/runner.rs](https://github.com/chainjump/chainjump-solver/blob/a7b494613166dbca2b5bc91010bc4b9c7f7fcc48/src/runner.rs)
- [chainjump-solver · docs/OPERATIONS.md](https://github.com/chainjump/chainjump-solver/blob/a7b494613166dbca2b5bc91010bc4b9c7f7fcc48/docs/OPERATIONS.md)

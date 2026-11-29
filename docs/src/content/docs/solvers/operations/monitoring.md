---
title: "Monitoring and maintenance"
description: "Observe deadlines, balances, provider health, recovery state, and protected operational evidence."
sidebar:
  order: 5
---

Prioritize active obligations and their deadlines. An idle scanner does not establish that payments, proofs, or nonces are progressing.

## Operational signals

| Watch | Investigate |
| --- | --- |
| Swap phase age and deadlines | Stalled award, payment, proof, or settlement |
| Ethereum providers and nonces | Stale reads, clock skew, private inclusion failures |
| Monero wallet and daemons | Sync, payment visibility, frozen inputs, mature inventory |
| Proof requests and funds | Ambiguous requests, attempt limits, requester balance |
| Admission state | Primary Monero failure, recovery-only conditions and unacknowledged losses |
| Storage | Free space, state errors, artifacts, and log growth |

These signals come from logs and state; no separate metrics endpoint is provided.

Inspect actionable events in time to respond before settlement deadlines. Automatic process restart and retained journals do not deliver external notifications. A primary Monero failure durably stops new bids across restarts while existing commitments recover through qualified relays; repair and explicitly acknowledge that incident before resuming admission.

The rehearsal uses local logs and status inspection by operator choice. External notification delivery is optional. The rehearsal setup sends no email, chat or webhook. An operator must
inspect these signals directly; a logged warning does not imply a message was delivered.

## Logging

The example writes `debug` JSON to synchronous stderr. Setting `logging.file` also writes to a private append-only file. Remote errors can expose sensitive material; diagnostic bodies may reach 32 MiB. Treat logs as private evidence.

`redact_urls = true` removes HTTP(S) locators, but cannot remove other secret text; the example is `false`. Log files must be regular and owner-only. Rotate externally and restart to reopen the file.

## State and artifacts

The state file has a **16 MiB** envelope. Its sibling `.artifacts/` directory is reserved for managed witnesses, proofs, and recovery files; keep configuration, secrets, ELF, and logs elsewhere.

The example **1,024 MiB** artifact threshold stops new bids while recovery continues. Terminal cleanup deletes owned files and syncs directories. Unknown files are preserved.

## Maintenance

Stop the runner before manual inspection or configuration changes. Protect backups and keep one active owner. Follow [upgrade requirements](/solvers/setup/installation/#upgrades) when changing releases. Preserve evidence and investigate losses before using [recovery commands](/solvers/operations/recovery/).

## Sources

- [chainjump-solver · src/logging.rs](https://github.com/chainjump/chainjump-solver/blob/2afa3d70efc062eda276a4b0d49ade611a851c23/src/logging.rs)
- [chainjump-solver · src/state.rs](https://github.com/chainjump/chainjump-solver/blob/2afa3d70efc062eda276a4b0d49ade611a851c23/src/state.rs)
- [chainjump-solver · src/artifacts.rs](https://github.com/chainjump/chainjump-solver/blob/2afa3d70efc062eda276a4b0d49ade611a851c23/src/artifacts.rs)
- [chainjump-solver · config/example.toml](https://github.com/chainjump/chainjump-solver/blob/2afa3d70efc062eda276a4b0d49ade611a851c23/config/example.toml)
- [chainjump-solver · docs/OPERATIONS.md](https://github.com/chainjump/chainjump-solver/blob/2afa3d70efc062eda276a4b0d49ade611a851c23/docs/OPERATIONS.md)

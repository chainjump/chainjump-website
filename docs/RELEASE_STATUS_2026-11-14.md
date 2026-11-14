# Release validation and deployment — 2026-11-14

The current candidate is deployed at `0x837e999606bd4b637d88e73380ac42862421e345`
in Ethereum block `26410519`. Its full live suite is **pending**. Public swaps
remain paused; the website's 2 XMR testing cap remains separate from the rehearsal's
0.002 XMR limit. External review and a fully funded production solver remain deferred.

The [prior R2 attempt](RELEASE_ATTEMPT_2026-11-14_R2.md) failed the controlled
Monero failover gate. All its paid swaps settled and its passive controls were
refunded. Its failure, proofs, costs and recovery evidence remain retained.

## Frozen candidate and completed checks

The harness remains `bb9e0c4807268b9e14167c35d1cbec334acdc197`, solver
`5d3b1fea3d67f62b55a3699925b838813d65f52d`, protocol
`f15a5a5b7409d968e8c10b6382ae7f2ced364870`, and RandomX integration
`af41b2c51b19d7a540ecbae781ad24ed569900d8`. No harness, solver or protocol
logic, timeout, auction duration or acceptance criterion changed for this attempt.

[Full preparation](release-evidence/2026-11-14-r3/preparation.json) passed all 28
stages, including 367 solver tests (one existing opt-in wallet test ignored),
6,504,527,758 guest cycles and 7,877,040,142 PGU. The retained current-guest proof
passed its read-only checks through both Ethereum endpoints. After prior-run cleanup,
the ordinary preparation command refreshed funding/nonces; its
[comparison](release-evidence/2026-11-14-r3/preparation-refresh-comparison.json)
requires identical configuration, source revisions, toolchains, guest, binaries,
helper and proof evidence. It did not rerun or replace the retained full test result.

The [independent deployment readback](release-evidence/2026-11-14-r3/deployment-readback.json)
matched the simulation and all seven immutable getters through both Chainstack
endpoints. An RPC read failed after broadcast; the unchanged `recover-deployment`
command finalized that same transaction. No second deployment was signed.
Both endpoints share one provider and do not constitute independent infrastructure.

The unpublished website/API binding uses its own
`history-sp1-6.10.0-20261114-r3.sqlite` index. Its 93 unit tests, 57 server tests
and 47 browser tests passed. September history and refunds remain preserved.

## Current live preflight

The initial start stopped before creator funding or intent creation because the
wallet's largest output was below the unchanged 0.001 XMR split fee reserve.
Aggregate XMR was sufficient, but the preceding runs had fragmented its outputs.
An ordinary [0.002 XMR self-transfer](release-evidence/2026-11-14-r3/preparation-wallet-self-transfer.json)
creates the required larger own output; its fee is 0.00039824 XMR. The signed bytes
were retained before relay. Although the wallet response timed out, all three
configured nodes and the wallet confirmed that exact transaction in block 3805946.
No duplicate transfer was created. The existing maturity gate must pass before the
same normal deployment resumes; no new paid proof request has been submitted.

## Remaining handoff

The seven-intent suite, six swap restarts, output-split restart, controlled Monero
failover and wallet restart, expirations and final verification remain required.
The halted persistent-service installation/restart test, final encrypted backup
restoration, verified release tags and website/API publication follow a genuine pass.
No external notifications are configured or planned. Local logs/status, persistent
halts and automatic service restarts are the accepted operating arrangement.

The existing [dependency assessment](https://github.com/chainjump/chainjump-solver/blob/5d3b1fea3d67f62b55a3699925b838813d65f52d/docs/DEPENDENCY_REVIEW_2026-11-12.md)
retains the open signing-arithmetic advisory and bounded trusted-host disposition;
no clean dependency-audit or outside-review claim is made.

# Release validation and deployment — 2026-11-14

The November 14 candidate is deployed at `0x837e999606bd4b637d88e73380ac42862421e345`
in Ethereum block `26410519`. Its full live suite **failed concurrent admission**.
Only one of four parallel bids entered the auction. Both actual paid swaps settled
and were independently verified. This is not a release verification pass. Public swaps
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

## Live attempt and recovery

The initial start stopped before creator funding or intent creation because the
wallet's largest output was below the unchanged 0.001 XMR split fee reserve.
Aggregate XMR was sufficient, but the preceding runs had fragmented its outputs.
An ordinary [0.002 XMR self-transfer](release-evidence/2026-11-14-r3/preparation-wallet-self-transfer.json)
created the required larger own output; its fee was 0.00039824 XMR. The signed bytes
were retained before relay. Although the wallet response timed out, all three
configured nodes and the wallet confirmed that exact transaction in block 3805946.
No duplicate transfer was created. The existing maturity gate passed at 04:14:45 UTC.
The normal fixed 16-way output split, its prescribed process kill and restart,
and output maturity then passed. The isolated swap settled at 04:53:52 UTC.

The four parallel intents and two passive controls were created together in
Ethereum block `26410961`. Their 61-second auction ended at 04:55:36 UTC. The
[admission evidence](release-evidence/2026-11-14-r3/admission-events.json) records:

| UTC time | Observed event |
| --- | --- |
| 04:54:44 | The first parallel payment was constructed in about 0.78 seconds. |
| 04:54:52 | Its bid was persisted; the next intent started wallet preparation. |
| 04:55:22 | That wallet `transfer` request reached the solver's 30-second deadline. |
| 04:55:32 | An Ethereum freshness probe also reached its 10-second deadline. |
| 04:55:53 | The next wallet `set_daemon` request timed out; the auction had closed. |

The native wallet log records failure to obtain `get_output_distribution`, with
`no_connection_to_daemon`, at 04:55:58. No injected outage was active. The harness
[stopped](release-evidence/2026-11-14-r3/run-failure.json) because all four parallel
bids were not durable, before controlled Monero failover or any of the six swap
restart boundaries. The frozen test criteria, timeouts and auction were unchanged.
No replacement intents or later paid attempt were created.

The normal recovery solver completed the one existing parallel commitment at
05:07:15 UTC. The [two actual settlements](release-evidence/2026-11-14-r3/recovered-settlements.json)
passed canonical receipt, bid, payment/nullifier and deleted-intent checks. The
recovery solver is stopped, with no active swaps, output rebalance or recorded
bond losses, at next nonce 96.

| Swap | Proof cost (PROVE) | Network proving time | Ethereum settlement |
| --- | ---: | ---: | --- |
| [clean_success](https://explorer.succinct.xyz/request/0x6df78fe1a391b281bf1a3265b82b1dc087b43cb0e7a2af2d3fa887e666299aa2) | 2.64045469432 | 139 s | [Transaction](https://etherscan.io/tx/0x7108a164ab8b0231cf835a76025356f1e6b8539abd485b3e0038872246ffa0ea) |
| [parallel_success_4](https://explorer.succinct.xyz/request/0xb19936dd5c30a7facf5db41ed5c90e670515488e9ac68e6ebc5a026b3238b7d2) | 2.61202171579 | 343 s | [Transaction](https://etherscan.io/tx/0x913951fcc60ac32a37998a3970d27045f66877e23056510346a88ec37a8be0ba) |

The [two proofs](release-evidence/2026-11-14-r3/proof-costs.json) cost
**5.25247641011 PROVE**. The requester balance after recovery was
**200.105461273410924753 PROVE**. This run does not establish four-way completion
time or successful fault handling at the intended concurrency.

The three unbid parallel intents and no-bid control were
[refunded](release-evidence/2026-11-14-r3/failed-run-cleanup.json) during the initial
cleanup. The deliberate winning-bid control retained 0.000105 ETH until its
**06:55:36 UTC** deadline. The [scheduled procedure](release-evidence/2026-11-14-r3/scheduled-cleanup.json)
[completed at 06:57 UTC](release-evidence/2026-11-14-r3/cleanup-completed.json):
the control expired, all three escrow balances reached zero, and the final encrypted
backup was restored and its wallet opened offline. The test result remains failed.
The [checkpoint backup](release-evidence/2026-11-14-r3/failed-run-backup-checkpoint.json)
verified 14 selected files and opened the restored wallet offline. It is local;
no off-host recovery is claimed. Tor identity files are excluded.

Through the partial cleanup at 05:16 UTC, [14 Ethereum receipts](release-evidence/2026-11-14-r3/ethereum-cost-reconciliation.json)
account for **0.001088094773178886 ETH** in gas, exactly matching the combined
controlled-wallet and escrow balance decrease. Internal creator funding is not spending.

## Provider diagnosis

The [standalone checks](release-evidence/2026-11-14-r3/rpc-path-diagnosis.json)
were kept outside the repositories and did not relay payments. Four direct
Kowalski distribution reads took 0.13–0.26 seconds; one through the existing proxy
timed out at 45 seconds. A subsequent 16-request proxy sample completed in
0.13–1.14 seconds. These successful samples do not eliminate intermittent failures.

Wallet preparation reproduced the problem without the proxy: a direct Kowalski
request exceeded the diagnostic client's 90-second deadline, and a direct Cake
request completed in 58.78 seconds. Twelve proxied preparations in that sample
completed in 0.68–2.48 seconds. The diagnosis does not support blaming only the proxy.
Wallet balance, pending transactions and frozen outputs were unchanged afterward.

Packet-header timing during the direct Kowalski stall showed a 341,728-byte gap
in the received TCP sequence, selective acknowledgments for later data, and delayed
gap-filling packets. This is evidence of a transport-delivery problem during that
request, not proof of where the loss occurred or of the cause of every earlier
failure. No explicit HTTP rate-limit response was observed. Provider rate limiting,
host networking and the intervening route are not conclusively distinguished.

## Remaining handoff

The output-split restart passed. A genuine full-suite pass, including all four
parallel settlements, six swap restarts, controlled Monero failover and wallet
restart, expirations and final verification, remains required. The intermittent
RPC transport failures must be resolved before another paid attempt is justified.
The halted persistent-service installation/restart test, final encrypted backup
restoration, verified release tags and website/API publication follow a genuine pass.
No external notifications are configured or planned. Local logs/status, persistent
halts and automatic service restarts are the accepted operating arrangement.

The existing [dependency assessment](https://github.com/chainjump/chainjump-solver/blob/5d3b1fea3d67f62b55a3699925b838813d65f52d/docs/DEPENDENCY_REVIEW_2026-11-12.md)
retains the open signing-arithmetic advisory and bounded trusted-host disposition;
no clean dependency-audit or outside-review claim is made.

# Failed full-suite attempt R2 and recovery — 2026-11-14

The first November 14 full suite **failed its controlled Monero failover gate**.
All four concurrent bids were included and all five paid swaps settled, with no
solver bond loss. The first two of six swap restart boundaries were exercised.
The harness stopped before injecting the planned outage because a real primary
RPC incident had already halted new bidding. Recovery preserved that halt and
did not create replacement intents or change the test's acceptance criteria.

The failed attempt is fully cleaned up and backed up. A fresh attempt uses the
same source pins, providers and parameters; see the
[current release status](RELEASE_STATUS_2026-11-14.md).
Public swaps remain paused. External review and a fully funded production solver
remain deferred; successful bounded tests do not establish public 2 XMR capacity.

## Completed validation

The [full preparation](release-evidence/2026-11-14/preparation.json) passed all 28
stages. Solver tests passed 367, with one existing opt-in wallet test ignored.
The unchanged guest executed 6,504,527,758 cycles and 7,877,040,142 PGU. Retained
current-guest proof verification passed through both configured Ethereum endpoints.
The website passed 93 unit tests, 57 server tests and 47 browser tests.

The contract at `0xefbfe80dcb6cc26eef6504947cc902c6f5f0968e` was deployed in block
`26409701`. [Separate anchored readbacks](release-evidence/2026-11-14/deployment-readback.json)
matched the simulated runtime and all seven immutable getters through both
Chainstack endpoints. These endpoints share a provider. The website/API bindings
are committed but not yet published; the public site remains paused.

## Live outcome and recovery

The [failure record](release-evidence/2026-11-14/run-failure.json) identifies a
`get_block` request through the Kowalski primary path that did not return within
the 30-second startup qualification window after the second controlled restart.
Cake and Chad qualified in approximately three seconds. The injected outage was
never enabled. The trace does not establish rate limiting, DNS, TLS or a specific
upstream transport cause. The primary had not reached local RandomX computation.
Eight subsequent direct/proxied reads returned the same block in 25–105 ms; they
do not establish that the intermittent delay has been eliminated.

All five [actual settlements](release-evidence/2026-11-14/recovered-settlements.json)
were independently verified, including canonical receipts, exact bids, consumed
transaction IDs, recipient-bound output nullifiers and deleted intents. The
recovery runner is stopped and drained at nonce 90, retaining its bidding halt.
These successful settlements do not turn the failed full suite into a pass.

| Swap | Proof cost (PROVE) | Network proving time | Ethereum settlement |
| --- | ---: | ---: | --- |
| [clean_success](https://explorer.succinct.xyz/request/0xaf454b38b9d67ed137671d69e16f6861d5dac41a12e0bc922ee89bbc2f57cb73) | 2.50304933858 | 177 s | [Transaction](https://etherscan.io/tx/0x4e41941e5cbf774966f1a868ede8751499d21b2abd4eeae21fb923e85d3daffd) |
| [parallel_success_1](https://explorer.succinct.xyz/request/0xf3bffe38f22ff982334d6119421aa4958570a479502073f5cfefce36f7035bc6) | 2.50502850798 | 150 s | [Transaction](https://etherscan.io/tx/0xf6f57ab1f72637263c107ec470c47f74c5052175f361833da1adfa73b73610fd) |
| [parallel_success_2](https://explorer.succinct.xyz/request/0x4a728a061c60768730ef40161ed3d776ea8c5a700e75baa6f7e7bb350715fd04) | 2.50502845416 | 430 s | [Transaction](https://etherscan.io/tx/0xf83ce4163579e40645de1ac4f7ea61bca8276335955ba2c4eec50eb1c5884fb1) |
| [parallel_success_3](https://explorer.succinct.xyz/request/0x3c5adcead0b874db46a26ec2e9db0179e03715fef448ee385133e871ee562e13) | 2.50502858312 | 407 s | [Transaction](https://etherscan.io/tx/0x93454e80a33efed5064b899ab368fab02f8c11a67f097bc4f27e03f68237d7ef) |
| [parallel_success_4](https://explorer.succinct.xyz/request/0x17a6bdb85808064e3715a70deea2e86dbd0d71ad6ad613223c807d4546852453) | 2.50371220364 | 152 s | [Transaction](https://etherscan.io/tx/0xe33de2777b0bdcb98d248f97dede466ede9ee66f3e313660814423b9d5643868) |

The five proofs cost **12.52184708748 PROVE**, based on their public network
receipts. The requester retains **205.357937683520924753 PROVE**, above the
unchanged 192 PROVE full-suite reserve. No extra fixture proof was requested.

Both passive controls are [refunded](release-evidence/2026-11-14/failed-run-cleanup.json),
all seven original intents are deleted, and contract/helper balances are zero.
Cleanup completed at 03:21:51 UTC and its timer was retired. The
[complete encrypted backup](release-evidence/2026-11-14/failed-run-backup-complete.json)
verified all 14 selected files and opened the restored wallet offline. It is a
local backup; no off-host recovery is claimed. Tor identity files are excluded.

The [19 Ethereum transaction receipts](release-evidence/2026-11-14/ethereum-cost-reconciliation.json)
account for **0.000949657420779345 ETH** in gas. This exactly matches the decrease
in combined controlled-wallet and escrow balances. Internal funding is not spending.
The unused test-user ETH was subsequently returned before the fresh attempt.

## Operating scope

The primary is Kowalski, followed by Cake and Chad. Official Monero v0.18.5.4
runs with TLS validation enabled. The [standalone qualification](release-evidence/2026-11-14/provider-qualification-20261113.json)
retains its sampling limits and observed outliers. No timeout, auction, concurrency
or acceptance criterion changed in this attempt. The operator accepts the
Ethereum privacy arrangement and chooses local logs/status, restart and persistent
halts without email, chat or webhook notifications.

The website's 2 XMR testing ceiling remains distinct from the rehearsal's
0.002 XMR solver limit. Persistent-service handoff and final website/API publication
remain pending successful full-suite verification. The existing
[dependency assessment](https://github.com/chainjump/chainjump-solver/blob/5d3b1fea3d67f62b55a3699925b838813d65f52d/docs/DEPENDENCY_REVIEW_2026-11-12.md)
retains the open signing-arithmetic advisory; no clean dependency-audit claim is made.

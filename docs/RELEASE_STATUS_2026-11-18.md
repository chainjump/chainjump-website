# Release validation and deployment — 2026-11-18

The unchanged full mainnet suite passed final independent verification at
**2026-11-18 04:18:29 UTC**. Its [public release evidence](release-evidence/2026-11-18/verified-release.json)
records exactly seven intents, five settlements, both expirations and no replacement
intents or recovery flow. The live harness completed at 04:17:42 UTC.

The matching SP1 6.10.0 contract is
[`0x73f27b7eec07f16ffd2919509093f57a0178d6fa`](https://etherscan.io/address/0x73f27b7eec07f16ffd2919509093f57a0178d6fa),
deployed in block `26438763`. The unchanged live suite settled its isolated swap
and all four concurrent swaps, completed all six swap restart boundaries, and
recovered through deliberate primary Monero failure and a wallet restart.
Both expiry controls passed; the contract, helper and default-bidder escrows are
empty, and the solver has no active swaps or output-rebalance work.

Public creation stays paused. The website's **2 XMR** testing cap is unchanged;
the installed rehearsal configuration has a separate **0.002 XMR** ceiling and
four workers. A fully funded production solver and independent outside review
remain excluded from this handoff. Historical failed runs retain their failures.

## Frozen release and preparation

| Repository | Revision |
| --- | --- |
| Protocol | `f15a5a5b7409d968e8c10b6382ae7f2ced364870` |
| Solver | `5d3b1fea3d67f62b55a3699925b838813d65f52d` |
| Deployment harness | `bb9e0c4807268b9e14167c35d1cbec334acdc197` |
| RandomX integration | `af41b2c51b19d7a540ecbae781ad24ed569900d8` |
| Website/API deployment binding | `6dbdf6ce67beeede9c9b3d6d0d91a23131e965ba` |

No solver, protocol, RandomX or harness source, timeout, acceptance criterion,
auction length or recovery flow changed for this attempt. Local measurement and
handoff scripts remain outside the repositories. The harness created exactly its
normal seven intents; no replacements or extra proof requests were submitted.

Full release preparation passed all 28 stages. This includes 367 solver tests
(one existing opt-in wallet test ignored), exact program-key reproduction, and
full execution of the retained current guest. The current-guest proof passed
gateway verification and the explicit production-settlement fork suite through
both configured Ethereum endpoints. All 156 harness unit tests passed.

ELF SHA-256 is
`32c40b4af7818afbe7d4be7c95b4814ee86b816bf065179c8eb53c12c08f2ec2`;
the program vkey is
`0x006945b62356b350b569ca073dd722f3987c09f7aa0210aceb8bf592458d0796`.
The independent deployment readback matched the canonical creation transaction,
all seven immutable getters and the simulated runtime byte for byte. The runtime
Keccak-256 is
`0x90cbbc4307ac0fbe199a5eac40711a7b93c12904dab4950b3096966b61dbbcb2`.
Deployment parameters remain a 5% bond, 61-second auction and 1–24 hour settlement
bounds. Both Ethereum routes use the user-supplied Chainstack endpoints; they
share a provider and do not establish infrastructure independence. The operator
accepted their Ethereum privacy properties; this run makes no new privacy claim.

## Live results and timing

The ordinary 16-way wallet output split, prescribed process kill/restart and
ten-confirmation maturity gate passed before intent creation. A preparatory
0.002 XMR self-transfer supplied the larger source output needed for that split;
it did not send funds to a new recipient.

All four parallel intents and the two passive controls entered together in one
Ethereum transaction. All four real solver bids entered the 61-second auction.
Two bids had 37 seconds remaining at inclusion; two had **one second**. This is
a successful rehearsal with narrow admission headroom, not a guaranteed sustained
throughput measurement. No auction or timing setting was relaxed.

The timing record explains part of that narrow margin: at 02:15:57 UTC, the
wallet still reported height 3808751 while the daemon reported 3808752. The two
remaining candidates retried normally and saw the wallet caught up at 02:16:13.
Their transactions were constructed in 0.423 and 0.360 seconds, persisted at
02:16:17 and 02:16:19, and included in the 02:16:35 block. This wallet refresh
lag is distinct from a slow or timed-out RPC response.

| Scenario | Creation to on-chain settlement | Proof request to fulfillment | PROVE charged |
| --- | --- | --- | --- |
| Isolated | 5m12s | 2m32s | 6.37823249770 |
| Parallel 1 | 9m36s | 4m36s | 2.72564010916 |
| Parallel 2 | 8m48s | 4m30s | 2.72564011924 |
| Parallel 3 | 9m12s | 4m31s | 2.72564269076 |
| Parallel 4 | 8m00s | 4m03s | 2.72564015508 |

The live harness ran for **2h25m35s**, from 01:52:07 to 04:17:42 UTC. All paid
workers had finished by 02:25:28; most remaining time was the fixed winning-bid
expiry, not a stalled payment or proof.

The concurrent timings include the deliberate process kills and provider fault.
The last worker completed 9m53s after batch creation. All five proofs passed local
verification and all five production settlements succeeded on Ethereum.

| Scenario | Proof request | Ethereum settlement |
| --- | --- | --- |
| Isolated | [Succinct](https://explorer.succinct.xyz/request/0x1e13d25cfe48122807786d9f16d2afeb62a6c63a33211f094d10af7da28962f2) | [Receipt](https://etherscan.io/tx/0xaf73ece3a9d7da7b5489650c1f58fd3cec8442212aa0d2a855cd6dcff0ee446d) |
| Parallel 1 | [Succinct](https://explorer.succinct.xyz/request/0x5c40a1d2c4f6ece01cd2f1eea85c12e62a321224eacaca678eb2a5f590662677) | [Receipt](https://etherscan.io/tx/0x5aee4e76fe704d666548c03b031ea01315feb397b60cb1cfe06cbcf8fdd6ed3c) |
| Parallel 2 | [Succinct](https://explorer.succinct.xyz/request/0x13faf79e648069254e4f09c174e2d1336df89a77f2a38ec016d697168dffdfe5) | [Receipt](https://etherscan.io/tx/0x5ac9e903b3448474add9eb5df399ebf9ad7f02808541ced66f46c9172daa77f0) |
| Parallel 3 | [Succinct](https://explorer.succinct.xyz/request/0x7c2891780d56d280de6614b14488f3c1db0aeed98b9409b6380ead2d781e56c9) | [Receipt](https://etherscan.io/tx/0xb3275668019a4b9a1f58ed3e28a0edc462dba4f65ed4c4210e8fd16d813b26b2) |
| Parallel 4 | [Succinct](https://explorer.succinct.xyz/request/0xabbb13418c3b63140a7faf782cac17f4fabb9d6378bf224af8c6e87bdeeb9bc4) | [Receipt](https://etherscan.io/tx/0xbfad75ac80c55f55f079e410a5c68c02737ee8994054e4751c283c69f7414a06) |

Five requests cost **17.28079557194 PROVE**, exactly matching the requester balance
decrease from 200.105461273410924753 to 182.824665701470924753 PROVE. Each fee is
the network's base fee plus reported PGU multiplied by the winning price. No
duplicate paid requests were observed. Monero fees for the preparatory self-transfer,
ordinary output split and five payments total **0.00194696 XMR**; all transfers
were between controlled addresses. The remaining wallet balance is **0.01764734 XMR**.
The [18-receipt Ethereum reconciliation](release-evidence/2026-11-18/ethereum-cost-reconciliation.json)
accounts for **0.001298760391104451 ETH** in deployment and suite gas, exactly
matching the combined controlled-wallet decrease. Internal funding and test
principal transfers are not spending. The pre-run return of unused November 14
creator ETH cost a separate 0.000004751654901 ETH. The current creator balance
remains controlled and unswept so the vanilla suite nonce verification stays repeatable.

## Provider observations

After the host reported migrating the VPS, a standalone 25-minute qualification
covered the actual Ethereum routes, Kowalski/Cake/Chad Monero providers, native
binary output-distribution requests, four-request bursts and generic Internet
controls. All 195 network requests and 126 RPC checks that reached the network
succeeded. Six initial local curl source-port bind errors were retained and every
affected target was subsequently retested successfully. No network timeout occurred.
The diagnostic programs and raw records remain outside the repositories.

During the live run, the five wallet payment constructions took 1.783, 0.933,
0.692, 0.423 and 0.360 seconds. Before fault injection, completed primary
`get_block` calls took at most 33 ms; the slowest fallback call took 870 ms.
Completed transaction-data reads took at most 1.087 seconds. There was no observed
recurrence of the earlier 30-second transport stalls. Some requests were interrupted
by the prescribed process kills, so completed-call statistics are not a count of
all attempted calls.

Two Ethereum `nonce too low` responses occurred while replaying an already mined
bid after a prescribed restart. The normal recovery path confirmed that original
transaction. They were not request timeouts or additional signed bids.

The harness injected its primary HTTP 500 fault after payment at 02:17:08 UTC.
The restarted wallet selected Cake over validated TLS; the solver retained the
unacknowledged primary-failure halt and settled every existing commitment. The
test's local proxy was only the existing fault-injection mechanism. Direct remote
provider configuration was restored after final verification, with validated TLS;
the test proxy is stopped.

## Operations and public handoff

The matching immutable solver/prover binaries and guest are installed under
`/opt/chainjump/releases/sp1-6.10.0-5d3b1fea3d67/`. The enabled persistent solver
uses `/var/lib/chainjump-solver/solver-state.json` and retains the unacknowledged
bidding halt. Its [forced-restart check](release-evidence/2026-11-18/persistent-service-restart.json)
preserved the complete state and nonce 108. The [encrypted backup restore](release-evidence/2026-11-18/final-backup-restore.json)
verified 22 selected files, opened the wallet offline and removed the temporary
restore. This is a local backup; no off-host recovery is claimed. Tor private keys
were neither inspected nor included.

The matching website/API release keeps creation paused and the 2 XMR website cap.
Its [publication check](release-evidence/2026-11-18/website-publication.json) records
the served build, API health, new index binding and retained historical indexes.
The frozen repositories use the annotated `sp1-6.10.0-20261118-verified` tag.

The first publisher invocation inherited `umask 077`, so its installed public npm
dependencies were unreadable to the API service. This briefly interrupted the main
read API. Public dependency permissions were restored locally and the unchanged
publisher was rerun with `umask 022`; publication and both public API checks then
passed. No application or deployment-harness code change was needed for that retry.

The agreed operational model uses local JSON logs/status, durable bidding halts
and systemd automatic restarts. **No external notifications are configured.**
The rehearsal configuration disables the ETH profitability gate and has test
exposure/fee budgets; it must remain halted until the separately deferred funded
production solver setup reviews those economics and explicitly acknowledges the
halt. Restoring connectivity alone does not re-enable bidding.

Website validation passed 93 frontend tests, 57 API tests, 47 browser tests,
type checking, the app/docs build and deployment-structure checks. Source
verification covered 75 pinned files, 30 pages and 65 configuration fields.
The new API index is `history-sp1-6.10.0-20261118.sqlite`; the original September
index and previous published November index remain separate and retained.

The production-only npm audit reported zero vulnerabilities. The complete audit
still reports 14 high-severity build-tool rollups, chiefly the unpatched
[picomatch advisory](https://github.com/advisories/GHSA-fc5q-39xc-vjpf): trusted
repository globs are used during builds, and this dependency is omitted from the
deployed API. The [Astro advisory](https://github.com/advisories/GHSA-r3h5-4585-7x3w)
requires the Node adapter's on-demand image endpoint; this deployment serves
static docs and has no such adapter. Dependencies were not changed to accommodate
the run. The [existing solver dependency assessment](https://github.com/chainjump/chainjump-solver/blob/5d3b1fea3d67f62b55a3699925b838813d65f52d/docs/DEPENDENCY_REVIEW_2026-11-12.md)
and its limitations remain applicable. No clean full-audit or independent-review claim is made.

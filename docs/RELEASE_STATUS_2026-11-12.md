# Release validation and deployment — 2026-11-12–13

The full SP1 6.10 deployment suite has **not passed**. Funding cleared the previous
preparation gate. The funded run passed preparation, deployment, the output-split
restart and isolated settlement, then failed concurrent admission when a wallet
preparation request timed out. Both paid swaps settled; the unused unbid intents
were refunded. The deliberate winning-bid control becomes refundable at
**2026-11-13T20:01:36Z**.

A corrected solver release is undergoing full preparation. No second funded live
run has started. Public creation remains paused. A fully funded production solver
and independent outside review remain excluded at the operator's request.
Independent review is strongly recommended before risking large amounts, but is
not a prerequisite for real-fund deployment.

The operator accepted the Ethereum privacy arrangement and requires no external
notifications. Local logs, status inspection, process restart and persistent safety
halts are the intended controls; no email, chat or webhook is configured.

## Release revisions

| Repository | Current revision |
| --- | --- |
| Protocol | `f15a5a5b7409d968e8c10b6382ae7f2ced364870` |
| Solver | `8c005676a61a0644247657c359046fc5cfedaad7` |
| Deployment harness | `e2d1d69` |
| RandomX | `af41b2c51b19d7a540ecbae781ad24ed569900d8` |
| Website implementation | `c900604f41b41b9bd88e0f6feb266fdef195cd9a` |

The funded run used solver `0bb34f0` and harness `3d2d66d`. Its full preparation
passed all **28 stages** on November 13. The
[preparation attestation](release-evidence/2026-11-13-funded/preparation.json)
retains those exact revisions and binary hashes; it does not attest the later fix.

The corrected solver passed **366 tests**, with the existing online wallet test
ignored and the unchanged full guest/key test filtered out. Release Clippy,
formatting and whitespace checks passed. The harness passed **156 tests**; its
only subsequent change is the solver revision pin. New full preparation will bind
the final binaries and repeat the guest gate.

The retained current-guest proof is request
`0x3788794b0bb312dc85115aa46cb74f5f9a1a65204dab1266081d0b4d9574572f`.
It passed local SP1 verification, both Ethereum gateways and production settlement
on a fork. Reproducible artifacts remain in the
[protocol evidence](https://github.com/chainjump/chainjump/tree/f15a5a5b7409d968e8c10b6382ae7f2ced364870/evidence/sp1-6.10.0-network-proof).
The [dependency assessment](https://github.com/chainjump/chainjump-solver/blob/8c005676a61a0644247657c359046fc5cfedaad7/docs/DEPENDENCY_REVIEW_2026-11-12.md)
retains unresolved audit findings; no clean dependency-audit claim is made.

## Funded-run deployment

| Setting | Value |
| --- | --- |
| Contract | `0x7ea16b68e3eb699cf12c5485e58d396fce578254` |
| Deployment block | `26407528` |
| Transaction | `0xdb90a27c60f2c1409a9cd5cbb1a454e17c48c1dc5de9754ecf67b379e5f3b4f2` |
| Runtime Keccak-256 | `0x90cbbc4307ac0fbe199a5eac40711a7b93c12904dab4950b3096966b61dbbcb2` |
| Program key | `0x006945b62356b350b569ca073dd722f3987c09f7aa0210aceb8bf592458d0796` |
| Bond / auction | 500 basis points / 61 seconds |
| Contract settlement bounds | 3,600–86,400 seconds |
| Rehearsal settlement window | 7,200 seconds |
| Solver concurrency / payment ceiling | 4 / 0.002 XMR per swap |
| Bond ceiling / wallet fee allowance | 0.000005 ETH / 0.001 XMR per payment |
| Price multiplier / fixed deduction | 0.99 / 0 XMR |
| Ethereum fee cap / priority fee | 1 gwei / 0.1 gwei |
| Proof cap / attempts / requester cushion | 12 PROVE / 3 per swap / 12 PROVE |

The [deployment record](release-evidence/2026-11-13-funded/deployment.json) and
[separate anchored readback](release-evidence/2026-11-13-funded/deployment-readback.json)
agree on creation input, receipt, runtime and all seven getters through both
operator-supplied Chainstack URLs. Runtime bytes match the constructor simulation.
This is not independent provider infrastructure or an outside audit. Deployment
used 1,425,070 gas, costing **0.000436514837655850 ETH**.

The earlier November contract, `0x552252a43f38fa6929cd299ec88ab12778ae1b57`,
had all 17 intents closed and zero balance before this run. Its
[historical evidence](release-evidence/2026-11-12/deployment.json) is retained.

## Funded-run outcome and cost

The [run result](release-evidence/2026-11-13-funded/run-result.json) records failure
explicitly. The split survived its forced restart and matured; the isolated swap
settled. Four eligible concurrent intents and two passive controls were then
created atomically in block **26407698**.

The auctions opened at 18:00:35 UTC and ended at 18:01:36. The first bid was
submitted at 18:00:54. Preparing the next unbroadcast XMR payment held the shared
admission turn until its 30-second HTTP timeout at 18:01:25. Another preparation
finished too late to leave a full Ethereum block for inclusion; a further worker
also saw a one-block wallet/daemon height mismatch. Only one bid became durable.

The harness refused to inject its Monero outage before all four bids were durable
and stopped the solver. **None of the six parallel restart boundaries or controlled
Monero failover was exercised.** The already-paid award was resumed with discovery
disabled and settled. Recovery did not turn the failed test into a pass. The solver
checkpoint is drained at nonce **78**, with no bond loss.

| Proof | Cost in PROVE | Ethereum settlement |
| --- | --- | --- |
| [Isolated swap](https://explorer.succinct.xyz/request/0x2bff9f7446902fdefd4851287ffdfd9a5fe112c79a08adf22a238f5824ee5d23) | 2.33567516264 | [Transaction](https://etherscan.io/tx/0xbf9bcea02c488f4f91419097ecea74028e7f48d713982daeb81e09abaf5a7c8b) |
| [Recovered parallel swap](https://explorer.succinct.xyz/request/0xf0c3d92121cae578f25b15f5591b01e171928d4c9235406e0c677788c2c26ac3) | 2.33375056160 | [Transaction](https://etherscan.io/tx/0xc5a4c02a84d7dd874ea4e0afeadcf31b73298b5f7fa0dc487ecf2197bd5aef5d) |

The two fulfilled proofs cost **4.66942572424 PROVE**. The requester subsequently
held **217.879784771000924753 PROVE**, above the unchanged 192 PROVE full-suite
reserve. The reserve covers capped retries and is not an expected spend. No extra
fixture proof was requested.

Three unbid eligible intents and the no-bid control are refunded. The winning
passive control and final helper withdrawal await the original deadline. A
journaled 0.003 XMR self-transfer prepared a sufficiently large output for another
unchanged split rehearsal, costing **0.00067136 XMR** and requiring normal maturity.
Diagnostic preparations were never relayed and paid no transaction fees.

## Corrections and provider findings

The solver now drains the bounded HTTP 401 challenge before Digest authentication.
Monero binds its nonce to the connection. The
[previous client](release-evidence/2026-11-13-funded/digest-reuse-before.json)
used another connection and failed; the
[corrected client](release-evidence/2026-11-13-funded/digest-reuse-after.json)
reused the connection and passed. No automatic transaction-RPC retry was added.

A metadata-only trace found five-second DNS waits before connecting to Monero.
The host now uses authenticated DNS over TLS to Quad9 and Cloudflare, persisted
in a networkd drop-in. The [follow-up sample](release-evidence/2026-11-13-funded/dns-tls-comparison.json)
had 200 lookups, no timeout and a maximum of 11.1 ms. This does not establish that
all remote RPC latency has been resolved.

The [wallet comparison](release-evidence/2026-11-13-funded/wallet-provider-comparison.json)
and [RPC timings](release-evidence/2026-11-13-funded/provider-rpc-timing.json)
identified repeated roughly 3 MB output-distribution downloads during decoy
selection. MoneroSafe and CakeWallet had preparation outliers of 20.313 and
35.872 seconds; a MoneroDevs preparation failed after 48.369 seconds. These are
unbroadcast diagnostic samples, not completed-swap throughput measurements.
Slow public-node responses remain a limitation for the 61-second auction.

Local RandomX fallback and verified wallet TLS fingerprints remain in place.
The provider delay is separate from PoW hashing and the DNS and Digest corrections.
No auction duration, test criterion, polling interval or price timer was relaxed.

## Operations and website

The wallet, API and quote cache remain active. The production solver is inactive;
its final state handoff and service-restart exercise await a passing full suite.
No external notification delivery is configured.

The earlier encrypted backup restored 13 explicitly selected files byte-for-byte
and opened the wallet offline. It predates this run; an updated final backup
remains due. No off-host recovery is claimed. The Tor identity is excluded from
all backup and release artifacts.

Website bindings for the funded-run contract and separate
`history-sp1-6.10.0-20261113-full.sqlite` index are committed but **not published**.
They passed 93 unit tests, 57 server tests, 34 app browser tests, 13 documentation
browser tests, builds, source verification and deployment validation. The live
website still uses the earlier November deployment and retains the September
refund view. Creation remains paused with the **2 XMR public testing cap**;
the rehearsal solver's 0.002 XMR ceiling is a separate setting.

Remaining technical work includes a passing full suite on the corrected release,
final deployment/binding verification, the halted-service handoff and restart check,
and an updated backup/restore record. Full production funding and outside review
remain excluded as requested.

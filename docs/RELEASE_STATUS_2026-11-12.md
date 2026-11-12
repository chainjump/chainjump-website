# Release readiness — 2026-11-12

The SP1 6.10 proof gate is complete. Source changes are committed and pushed.
New swaps remain paused; no replacement mainnet contract or current-release live
swap has been submitted. Independent outside review and a fully funded production
solver are excluded from this work at the operator's request.

The operator subsequently accepted the current Ethereum privacy arrangement and
confirmed that this deployment must send no external notifications. Neither
privacy confirmation nor an alert destination remains a blocker. The Monero
witness-data and recovery-provider failures below still block the live suite.

## Frozen sources and proof

| Repository | Revision |
| --- | --- |
| Protocol | `f15a5a5b7409d968e8c10b6382ae7f2ced364870` |
| Solver | `225aed87776c2412203645efbcc971ef72e92caf` |
| Deployment harness | `b77ba057eec9e21c36ff3236dbcf50006d4cd4f1` |
| RandomX | `af41b2c51b19d7a540ecbae781ad24ed569900d8` |
| Website implementation (after cap restoration) | `d88313a9d9fd167428da7a026b945b70b4152520` |

The harness pins the solver and protocol above; the solver pins that protocol.
The current guest was reproduced byte-for-byte with the pinned SP1 Docker image.
Its fulfilled network proof passed local verification, Ethereum gateway calls
through both replacement endpoints, and production settlement on an Ethereum fork.
The proof bundle, request, identities and measured cost are retained in the
[protocol evidence](https://github.com/chainjump/chainjump/tree/f15a5a5b7409d968e8c10b6382ae7f2ced364870/evidence/sp1-6.10.0-network-proof).

The solver passed 362 tests, including its complete key-derivation test and the
official Monero wallet test, plus seven Solidity tests. The harness passed 150
Python tests and four helper-contract tests. Formatting and lint checks passed.
The solver's raw dependency audit remains nonzero; the
[dependency assessment](https://github.com/chainjump/chainjump-solver/blob/225aed87776c2412203645efbcc971ef72e92caf/docs/DEPENDENCY_REVIEW_2026-11-12.md)
records the open signing-arithmetic timing risk and bounded rehearsal disposition.

The final `prepare --full` run completed all **28 stages** at
2026-11-12T02:33:12Z: source tests/lints, final binary builds, program-key
reproduction, artifact checksums, complete guest execution, both gateway checks
and production-requester capacity. Its journal remains in `prepared` phase.
Binary hashes and the [sanitized preparation record](release-evidence/2026-11-12/prepare.json)
are retained alongside this report. Preparation does not waive provider or operational requirements.

## Contract and exposure plan

Foundry's non-broadcast simulation and separate read-only creation calls through
both endpoints agree on the proposed runtime and every getter. This is simulation
evidence, not a deployment receipt. Recheck nonce, balances, fees and provider
qualification immediately before any future broadcast.

| Setting | Planned value |
| --- | --- |
| Predicted contract at deployer nonce 48 | `0x552252a43f38fa6929cd299ec88ab12778ae1b57` |
| Simulated runtime Keccak-256 | `0x90cbbc4307ac0fbe199a5eac40711a7b93c12904dab4950b3096966b61dbbcb2` |
| Program key | `0x006945b62356b350b569ca073dd722f3987c09f7aa0210aceb8bf592458d0796` |
| Bond / auction | 500 basis points / 61 seconds |
| Contract settlement bounds | 3,600–86,400 seconds |
| Rehearsal settlement window | 7,200 seconds |
| Solver concurrency / payment ceiling | 4 / 0.002 XMR per swap |
| Bond ceiling / wallet fee allowance | 0.000005 ETH / 0.001 XMR per payment |
| Price multiplier / fixed deduction | 0.99 / 0 XMR |
| Ethereum fee cap / priority fee | 1 gwei / 0.1 gwei |
| Proof cap / attempts / requester cushion | 12 PROVE / 3 per swap / 12 PROVE |

The simulation estimated 1,852,591 gas, reserving 0.001852591 ETH at the configured
fee cap. The predicted address has no deployed code. The service candidate config
passes syntax/policy validation but intentionally has no usable deployment scan
start and is not installed as the active service config. No new solver state was
initialized and no EVM/requester nonce ownership was handed to a running solver.

## Provider blockers and live suite

The [current provider qualification record](https://github.com/chainjump/chainjump-deployment-test/blob/b77ba057eec9e21c36ff3236dbcf50006d4cd4f1/docs/PROVIDER-QUALIFICATION-2026-11-12.md)
retains the new diagnostic evidence and distinguishes capability from privacy:

- Both replacement Ethereum endpoints included always-reverting and
  valid-at-simulation/later-reverting transactions, consumed their nonces and
  permitted subsequent valid returns. The operator has accepted the current
  Ethereum privacy arrangement. This is an operator decision; the RPC probes
  establish inclusion behavior. Both URLs use one provider, which the harness
  permits for the bounded rehearsal.
- The configured Monero primary omits requested PoW hashes. One recovery endpoint
  has no DNS address and the other timed out. The five public nodes used by the
  website also omit PoW hashes. None passed the solver's complete suitability
  requirement. This host has only 17 GiB free and cannot host a mainnet node on
  its present storage.

The [follow-up read-only check](release-evidence/2026-11-12/monero-followup-probes.json)
at 06:16 UTC confirmed that the primary is reachable and synchronized at height
3,804,587, but restricted and still returning an empty requested PoW hash. The
first recovery endpoint still failed DNS resolution and the second timed out.
The local wallet RPC service is enabled and active. The primary's failure is a
missing solver capability, while the recovery endpoints have availability problems.

### Why the same primary worked previously

The retained September 7 and 9 configurations also used
`https://node.monerosafe.com`. Their logs record successful `get_block` calls to
that host immediately followed by nonempty PoW hashes and successful work
selection. Read-only requests on November 12 for those same two historical blocks,
again with `fill_pow_hash=true`, returned status `OK` with an empty `pow_hash`.
The [sanitized comparison](release-evidence/2026-11-12/monero-history-comparison.json)
retains these observations without wallet identifiers or transaction secrets.

The witness builder already required this field in the August 5 initial solver
and the successful September release. November 5 added automatic startup
qualification and extended witness-data requirements to the recovery relays.
That change detects the failure before bidding; removing the startup check would
leave the same missing-field failure in witness construction after payment.

Monero's [restricted RPC implementation](https://github.com/monero-project/monero/blob/v0.18.5.1/src/rpc/core_rpc_server.cpp#L2537)
suppresses requested PoW hashes. The observations establish changed responses on
the primary endpoint; they do not establish when or why the provider changed its
configuration or backend. A compatible daemon response or an implemented and
validated local PoW-computation fallback is needed to restore this capability.

Until the Monero requirements are resolved, the new seven-intent live suite, six
controlled restart boundaries, payment-followed-by-Monero-failover, four-way
completion times and live proof costs remain unperformed. September results are
historical, not evidence for this release. The new proof took 219 seconds; that
single fixed-fixture proof is not a concurrent end-to-end swap benchmark.

## Host operations and website

The API, quote cache and authenticated loopback wallet RPC are enabled and active.
The solver systemd unit and persistent state directory are installed; the solver
remains disabled/inactive. Wallet output now uses the persistent `chainjump`
journal namespace, with a 5 GiB budget and 10 GiB free-space reserve.

The final encrypted local backup restored all 13 explicitly selected files byte-for-byte,
including the prepared release journal and report.
The restored wallet opened offline with the official CLI and matched the expected
public primary address. This does not establish off-host recovery or recovery of
an active current-release solver state. External notifications are disabled by
operator choice: no email, chat, webhook or other notification destination is
required for this deployment. Local diagnostic logs, automatic process restart
and persistent safety halts remain in place. The operator inspects logs/status
directly; the supplied solver and service units do not send notifications.

The published website defaults to paused, rechecks availability before review and
signing, preserves history/refunds, and limits test amounts to 2 XMR at market
price with no fixed pricing deduction. Its unmeasured two-minute completion claim
was removed. Public docs now distinguish the verified SP1 6.10 guest from the
September immutable contract. The old index is preserved and its separate SQLite
backup passed an integrity check; a new deployment must receive a separate
database and matching frontend/API fixture before activation.

The initial paused publication incorrectly applied the deployment rehearsal's
0.002 XMR ceiling to the website. After the operator questioned that change, the
pre-existing 2 XMR website policy was restored and republished at 16:16 UTC.
The rehearsal retains its separate 0.002 XMR payment ceiling. New website swaps
remain paused; neither limit establishes available solver liquidity. The earlier
publication evidence records the original 0.002 XMR observation, while the
[cap restoration check](release-evidence/2026-11-12/website-cap-restoration.json)
records the correction. The documentation refresh was part of the requested
release work; conflating the rehearsal budget with public website policy was
unnecessary.

Website validation passed 90 unit tests, 56 server tests, 33 application browser
tests across the full and focused runs, and 13 documentation browser tests. Builds,
type checking, 74 pinned-source provenance checks and deployment validation passed.
The npm audit reports zero vulnerabilities. Publication checks verify the public
API is healthy with `swapsEnabled=false` and the installed app/docs match the build.
The subsequent cap correction passed all 90 unit and 56 server tests, eight
focused application browser tests, all 13 documentation browser tests, source
verification, builds and deployment validation. Public checks confirmed the 2 XMR
notice, matching documentation, accessible history and `swapsEnabled=false`.

## Expenditure

One current-guest proof was requested. The observed PROVE balance debit was
2.24127223266 PROVE; the retained receipt was not yet finally settled at capture.
All Ethereum revert probes, funding and returns cost 0.000046839259739372 ETH.
Unused probe balances were returned. No deployment gas or live XMR payment was
spent.

## Evidence index

- [Preparation and executable hashes](release-evidence/2026-11-12/prepare.json)
- [Non-broadcast constructor plan](release-evidence/2026-11-12/deployment-plan.json)
- [Two-endpoint runtime and getter simulation](release-evidence/2026-11-12/deployment-runtime-simulation.json)
- [Local operations and restore checks](release-evidence/2026-11-12/operations.json)
- [Publication verification](release-evidence/2026-11-12/website-publication-verification.json)
- [Public browser check](release-evidence/2026-11-12/website-public-browser.json)
- [Subsequent operator decisions](release-evidence/2026-11-12/operator-decisions.json)
- [Follow-up Monero capability and liveness check](release-evidence/2026-11-12/monero-followup-probes.json)
- [Historical Monero capability comparison](release-evidence/2026-11-12/monero-history-comparison.json)
- [Website cap restoration and publication check](release-evidence/2026-11-12/website-cap-restoration.json)

The current published website revision is `2c42017282d74f12a9023be31f677a327b2ba37e`.
The prior publication was `65f006e6a3272bcdb255729fb131048ea0202c80`.
The later evidence-only commits do not change served assets or bindings.

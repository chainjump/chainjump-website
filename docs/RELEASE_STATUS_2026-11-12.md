# Release validation and deployment — 2026-11-12–13

The full SP1 6.10 deployment suite has **not passed**. Its immutable contract is
deployed and the latest concurrent run settled all four swaps, but failed the
Monero failover check and exercised only two of six required swap restart boundaries.
All prior intents are now closed. The wallet TLS fix passed a real connection test
against all three configured HTTPS providers. A fresh full run is being prepared
with the original harness criteria. New public swaps remain paused.
A fully funded production solver and independent outside review remain
excluded at the operator's request. Independent review is strongly recommended
before risking large amounts, but is not a prerequisite for real-fund deployment.

The operator accepted the Ethereum privacy arrangement and requires no external
notifications. Logs, status inspection, automatic process restart and persistent
safety halts remain in place. No email, chat, webhook or other delivery is configured.

## Frozen release

| Repository | Revision |
| --- | --- |
| Protocol | `f15a5a5b7409d968e8c10b6382ae7f2ced364870` |
| Solver | `0bb34f0d3fd418c36b91765dd83fd08fb7a461bc` |
| Deployment harness | `3d2d66d6c080c5b8e82bc130448c36120fe42b0a` |
| RandomX | `af41b2c51b19d7a540ecbae781ad24ed569900d8` |
| Website implementation | `3d78541` |

The earlier `prepare --full` completed all **28 stages** at
**2026-11-12T23:59:24Z** for solver `a7b4946` and harness `0a08a00`.
The [historical preparation record](release-evidence/2026-11-12/prepare.json)
retains those exact revisions and executable hashes; it is not an attestation of
the later TLS correction.

On November 13 the current solver passed **366 tests**, including the full
guest/key derivation test; its separate unfunded live-wallet test also passed.
The current harness passed **156 tests**. Formatting, Clippy, Solidity tests,
program-key reproduction and final release builds passed. The current preparation
passed **27 of 28 stages**, including full guest execution (6,504,527,758 cycles;
7,877,040,142 PGU) and gateway verification through both Ethereum endpoints.
Current-guest production-settlement fork checks also passed through both endpoints
at **06:52 UTC**. The final preparation stage failed its funding requirement.
The proof account held **168.007026588507063848 PROVE** at 06:50 UTC, below the
unchanged **192 PROVE** full-suite reserve. At least **24 additional PROVE** is
needed before the funded run. The reserve covers three capped attempts for each
of five swaps plus the requester cushion; it is not an expected expenditure.
The [preparation outcome](release-evidence/2026-11-13/full-preparation-outcome.json)
records the failed gate explicitly. A separate basic preparation binds the final
binaries with `full=false`; it does not turn the failed full preparation into a pass.

The current guest's retained proof is request
`0x3788794b0bb312dc85115aa46cb74f5f9a1a65204dab1266081d0b4d9574572f`.
It passed local SP1, two-endpoint gateway and production-settlement fork verification.
No second fixture proof was requested for the final preparation. Its reproducible
ELF, keys, proof and measured cost remain in the
[protocol evidence](https://github.com/chainjump/chainjump/tree/f15a5a5b7409d968e8c10b6382ae7f2ced364870/evidence/sp1-6.10.0-network-proof).
The raw dependency audit is not clean; the existing
[dependency assessment](https://github.com/chainjump/chainjump-solver/blob/0bb34f0d3fd418c36b91765dd83fd08fb7a461bc/docs/DEPENDENCY_REVIEW_2026-11-12.md)
records its findings and bounded rehearsal disposition.

## Deployed contract and exposure

| Setting | Value |
| --- | --- |
| Contract | `0x552252a43f38fa6929cd299ec88ab12778ae1b57` |
| Deployment block | `26402311` |
| Transaction | `0x80b24fe907f9bba118897e09ca45f2f89a68238a8042f54e361aeaf2cb09cb99` |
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

The [canonical deployment record](release-evidence/2026-11-12/deployment.json)
and [separate anchored readback](release-evidence/2026-11-12/deployment-readback.json)
match the creation input, receipt, runtime and all seven immutable getters through
both configured Ethereum endpoints. Runtime bytes equal the prior constructor
simulation. Both endpoints use Chainstack; this is not independent infrastructure
or an outside audit. Deployment consumed **1,425,070 gas** and
**0.000214369790103570 ETH**.

## Providers and live suite

The missing-PoW blocker is cleared. The solver computes an omitted `pow_hash`
locally with the pinned RandomX implementation, verifies network difficulty and
caches successful results by block and seed. Cold computation is approximately
three seconds on this host. Cached block reads still include provider requests;
the cache lookup itself was not measured as a 0.1-second operation.

Full read-only qualification passed for `https://node.monerosafe.com`,
`https://xmr-node.cakewallet.com:18081` and `https://node.monerodevs.org:18089`.
The live suite's loopback proxy forwards the primary's full RPC paths. Its
controlled outage is armed only after a durable parallel payment, with wallet
restart, recovery-relay selection and persistent bidding-halt checks.

The November 13 concurrent run admitted all four eligible intents from one atomic
batch. It settled all four after operator recovery, but wallet TLS validation
prevented the required recovery-provider test from passing. Only the bid-persisted
and award-confirmed restart boundaries ran. This remains a failed test, despite
successful settlement and cleanup.

The solver now verifies the daemon certificate's chain, validity and hostname
itself, then pins the verified leaf fingerprint in the wallet. It never enables
arbitrary-certificate acceptance. Actual online tests passed for all three
providers; a wrong fingerprint and an empty CA bundle were rejected.

At 06:35 UTC both Ethereum endpoints independently confirmed that all **17**
intents on this deployment are deleted and its ETH balance is zero. The final
passive control and helper funds were returned. The new full suite will use a
fresh deployment with the same immutable settings, because the unchanged harness
only reuses deployments whose previous full suite passed verification. No new
contract or paid proof has yet been submitted for that run. No completed
current-release live-suite performance or cost claim is made.

The wallet has enough total XMR, but previous splits left its largest output below
the unchanged 0.001 XMR conditioning fee reserve. A **0.003 XMR self-transfer** was
relayed to the same wallet, costing **0.00050728 XMR**. It is included and awaiting
normal output maturity before the 16-way split rehearsal. No additional XMR funding
is required. The test creator also returned **0.002 ETH** internally to the shared
wallet so the fresh suite can retain its original ETH reserves.

## Operations and website

The authenticated loopback wallet, API and quote cache remain active. The solver
service definition validates and remains disabled; its verified binaries and guest
are staged under a versioned installation directory. The final state handoff and
automatic service-restart exercise await a passing full suite. No external
notification delivery is configured.

A fresh local AES-256 encrypted backup restored all **13** explicitly selected
wallet/configuration/checkpoint files byte-for-byte on November 13. Its wallet
opened offline with the expected primary address, and temporary restored files
were removed. The drained solver checkpoint retains nonce **72**. No off-host
recovery is claimed; the Tor identity is excluded from backup and release artifacts.

The website implementation binds the browser and API to the new deployment and
uses a separate `history-sp1-6.10.0.sqlite` index. September retains its original
index and `/september/#history` refund view on a separately bound loopback API.
The migration preserves old browser pending records, rejects September creation
and retains the **2 XMR public testing limit**, zero fixed deduction and paused
creation policy. The rehearsal's 0.002 XMR ceiling is not the public website cap.

The published configuration documentation now distinguishes two-second candidate
polling from five-second successful price refreshes and describes verified wallet
certificate fingerprints. Its citations follow the current solver revision. This
documentation update passed all **13 browser tests**, **75 pinned-source checks**,
**65 configuration-field checks** and the documentation build. Public verification
at **06:54 UTC** confirmed the updated pages, matching installed build bytes and
healthy paused APIs for both deployments. Application bindings and the 2 XMR cap
were not changed by this documentation publication.

The online September index backup passed integrity and deployment-binding checks
with **70 events** before cutover. The new implementation passed **93 unit tests,
57 server tests and all 34 application browser tests**, including the old-contract
refund path and isolation of pending records. All 13 documentation browser tests, documentation type checks, builds, 75 pinned
source checks and deployment validation passed. Publication completed at
2026-11-13T00:15Z. Both public APIs are healthy with `swapsEnabled=false`;
public browser checks confirmed the 2 XMR notice, both history views and current
contract documentation without browser errors. Installed app/docs bytes match
the validated builds. The earlier accidental cap reduction and its correction
remain recorded in the [cap restoration evidence](release-evidence/2026-11-12/website-cap-restoration.json).

## Earlier expenditure and retained evidence

The retained current-guest fixture proof debited 2.24127223266 PROVE at observation;
its receipt was not finally settled at that capture. Earlier Ethereum provider
probes cost 0.000046839259739372 ETH and returned their unused balances. These are
separate from the new deployment gas and live-suite costs.

- [Preparation and executable hashes](release-evidence/2026-11-12/prepare.json)
- [Canonical deployment](release-evidence/2026-11-12/deployment.json)
- [Anchored runtime, getter and provenance verification](release-evidence/2026-11-12/deployment-readback.json)
- [Historical local backup and operations checks](release-evidence/2026-11-12/operations.json)
- [Operator decisions](release-evidence/2026-11-12/operator-decisions.json)
- [Historical cap restoration](release-evidence/2026-11-12/website-cap-restoration.json)

- [Current publication and index verification](release-evidence/2026-11-12/website-current-public-verification.json)
- [Current public browser check](release-evidence/2026-11-12/website-current-public-browser.json)
- [November 13 validation, cleanup and backup checks](release-evidence/2026-11-13/current-release-checks.json)
- [November 13 preparation funding blocker](release-evidence/2026-11-13/full-preparation-outcome.json)
- [Current-guest settlement forks through both endpoints](release-evidence/2026-11-13/current-guest-fork-checks.json)
- [Published timer and TLS documentation verification](release-evidence/2026-11-13/docs-public-verification.json)

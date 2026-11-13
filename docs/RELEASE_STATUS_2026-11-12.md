# Release validation and deployment — 2026-11-12–13

The SP1 6.10 release passed final preparation and its matching immutable contract
is deployed. The authorized bounded live suite is running. New public swaps remain
paused. A fully funded production solver and independent outside review remain
excluded at the operator's request. Independent review is strongly recommended
before risking large amounts, but is not a prerequisite for real-fund deployment.

The operator accepted the Ethereum privacy arrangement and requires no external
notifications. Logs, status inspection, automatic process restart and persistent
safety halts remain in place. No email, chat, webhook or other delivery is configured.

## Frozen release

| Repository | Revision |
| --- | --- |
| Protocol | `f15a5a5b7409d968e8c10b6382ae7f2ced364870` |
| Solver | `a7b494613166dbca2b5bc91010bc4b9c7f7fcc48` |
| Deployment harness | `0a08a0067051b641767749fa3e7c9292eb7eaaeb` |
| RandomX | `af41b2c51b19d7a540ecbae781ad24ed569900d8` |
| Website implementation | `3d78541` |

Final `prepare --full` completed all **28 stages** at **2026-11-12T23:59:24Z**.
It checked source tests and lints, final executables, the reproduced program key,
artifact checksums, complete guest execution, both Ethereum gateway verifications
and production requester capacity. The final solver also passed the separately
invoked official-wallet HTTPS selection test. The harness passed **156 tests**.
The [preparation record](release-evidence/2026-11-12/prepare.json) binds exact
source revisions and executable hashes.

The current guest's retained proof is request
`0x3788794b0bb312dc85115aa46cb74f5f9a1a65204dab1266081d0b4d9574572f`.
It passed local SP1, two-endpoint gateway and production-settlement fork verification.
No second fixture proof was requested for the final preparation. Its reproducible
ELF, keys, proof and measured cost remain in the
[protocol evidence](https://github.com/chainjump/chainjump/tree/f15a5a5b7409d968e8c10b6382ae7f2ced364870/evidence/sp1-6.10.0-network-proof).
The raw dependency audit is not clean; the existing
[dependency assessment](https://github.com/chainjump/chainjump-solver/blob/a7b494613166dbca2b5bc91010bc4b9c7f7fcc48/docs/DEPENDENCY_REVIEW_2026-11-12.md)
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

The wallet output split was relayed and the solver recovered after the intended
SIGKILL. Output maturity, the clean swap, four parallel settlements, six further
restart boundaries, Monero failover and both expirations remain in progress.
No completed live-suite performance or cost claim is made yet.

## Operations and website

The authenticated loopback wallet, API and quote cache remain active. The solver
service is installed and remains disabled outside the harness while the suite
owns the state and nonces. Local encrypted backup restoration was previously
verified, including an offline wallet identity check; a final live-release state
backup and service restart exercise remain to be recorded. No off-host recovery
is claimed.

The website implementation binds the browser and API to the new deployment and
uses a separate `history-sp1-6.10.0.sqlite` index. September retains its original
index and `/september/#history` refund view on a separately bound loopback API.
The migration preserves old browser pending records, rejects September creation
and retains the **2 XMR public testing limit**, zero fixed deduction and paused
creation policy. The rehearsal's 0.002 XMR ceiling is not the public website cap.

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

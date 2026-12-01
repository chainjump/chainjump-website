# Current release and launch status

## December 1 website status

**Public swap creation is enabled for mainnet testing.** The November 20
website change restored the swap form on the November 18 contract. On
December 1, selecting **Continue** on the live site opened the form, and the
public API reported `swapsEnabled: true`. The website caps each intent at
**1 XMR of market value** before fees and slippage. Filling an intent requires
a bid from a funded solver.
[November 20 website change](https://github.com/chainjump/chainjump-website/commit/c2357f57f1e6e8f5bfa051fa6149aa6959e0f86f) · [Live API health](https://chainjump.org/api/health)

## November 29 solver rehearsal

Solver `9371e74` and harness `ba4de39` passed independent mainnet verification
on **2026-11-29 at 06:45:23 UTC** using the November 18 contract. One isolated
swap and four parallel swaps settled. The no-bid and winning-bid expiry cases
also passed, bringing the contract from seven intents to fourteen. The solver
completed six swap restarts, an output-split restart and the primary Monero
outage test. A transient Ethereum block read interrupted the expiry wait. The
harness resumed from its saved checkpoint.

The two price ratios differed by **0.1124%** for the isolated bid and
**0.0178%** for each parallel bid, within the configured 2% limit. The five
proofs cost **15.62051399168 PROVE**. After the helper withdrawal, contract
escrow was zero and the solver had no pending swaps. The installed rehearsal
service resumed at confirmed Ethereum nonce 119 with new bidding halted.
[Verified results, fees and transaction references](release-evidence/2026-11-29/solver-rerun.json)

## November 18 launch status

The unchanged full mainnet suite passed final verification on **2026-11-18 at
04:18:29 UTC**. This is the shared status record for the protocol, solver, harness
and website. The reusable installation and validation guides describe procedures;
older attempts and development notes do not establish current launch blockers.

At the November 18 publication check, the website had paused public swap
creation. The rehearsal solver had bidding halted, a **0.002 XMR** limit, and
four workers. [November 18 publication check](release-evidence/2026-11-18/website-publication.json)

## Verified deployment and release

Contract: [`0x73f27b7eec07f16ffd2919509093f57a0178d6fa`](https://etherscan.io/address/0x73f27b7eec07f16ffd2919509093f57a0178d6fa),
deployed in block `26438763` by
[transaction 0x384da69e…eca87](https://etherscan.io/tx/0x384da69e86e5647d35c22dcf9e2ffe126eec65a010208f5a1e27fb96d82eca87).
The immutable settings are a 5% bond, 61-second auction and 1–24 hour settlement
bounds. The [deployment readback](release-evidence/2026-11-18/deployment-readback.json)
matched the runtime, creation input and all getters through both Ethereum routes.
Changing immutables or guest identity requires a different contract.

| Tested component | Frozen revision |
| --- | --- |
| Protocol | `f15a5a5b7409d968e8c10b6382ae7f2ced364870` |
| Solver | `5d3b1fea3d67f62b55a3699925b838813d65f52d` |
| Harness | `bb9e0c4807268b9e14167c35d1cbec334acdc197` |
| RandomX | `af41b2c51b19d7a540ecbae781ad24ed569900d8` |
| Website/API deployment binding | `6dbdf6ce67beeede9c9b3d6d0d91a23131e965ba` |

The annotated `sp1-6.10.0-20261118-verified` tags retain the verified release.
Later documentation and website-hosting changes do not rewrite these binary or
contract attestations. Program identities and deployment details are published in
the [deployment reference](https://docs.chainjump.org/reference/deployment/).

## Completed verification

- All 28 preparation stages, 367 solver tests (one existing opt-in test ignored),
  156 harness tests, guest/key reproduction and current-guest local/gateway proof
  verification passed. Production settlement fork checks passed through both routes.
- Exactly seven intents: one isolated and four parallel swaps settled; no-bid and
  winning-bid expirations passed. All six swap restart boundaries, the output-split
  restart, and primary Monero failure after payment with wallet restart passed.
- No replacement intents, recovery rerun or duplicate paid proofs were needed.
  The [final suite evidence](release-evidence/2026-11-18/verified-release.json)
  records empty contract/helper/default-bidder escrows and no remaining swaps.
- Persistent solver [restart](release-evidence/2026-11-18/persistent-service-restart.json)
  and [encrypted backup restoration](release-evidence/2026-11-18/final-backup-restore.json)
  passed. The backup is local; off-host recovery was not claimed. Tor identity
  material was excluded.
- Website/API publication, separate index binding and retained historical indexes
  passed [publication checks](release-evidence/2026-11-18/website-publication.json).
  Validation passed 93 frontend, 57 API and 47 browser tests. The first publisher
  invocation's restrictive file permissions were corrected locally; the unchanged
  publisher then passed. No solver or harness implementation changed for the run.

## Timing, costs and proof receipts

The live suite took **2h25m35s**. All paid workers finished at 02:25:28 UTC; the
remaining wait was mainly the deliberate two-hour winning-bid expiry. Isolated
settlement took 5m12s; the four parallel settlements took 8m00s–9m36s from creation.
Two bids had only one second remaining at inclusion, so this rehearsal does not
establish a sustained-throughput guarantee.

The [measurements](release-evidence/2026-11-18/live-measurements.json) record payment
construction at 0.360–1.783 seconds and no recurrence of the earlier 30-second
transport stalls. Normal wallet synchronization lag still affected admission.

| Cost | Total |
| --- | --- |
| Five proof requests | 17.28079557194 PROVE |
| Deployment and suite gas, 18 receipts | 0.001298760391104451 ETH |
| Monero preparation, output split and five payment fees | 0.00194696 XMR |

[Proof charges](release-evidence/2026-11-18/proof-cost-reconciliation.json),
[Ethereum reconciliation](release-evidence/2026-11-18/ethereum-cost-reconciliation.json)
and [Monero fees](release-evidence/2026-11-18/wallet-balance-after-payments.json)
retain exact accounting. The earlier return of unused November 14 creator ETH
cost a separate 0.000004751654901 ETH. Controlled principal transfers are not fees.

| Scenario | Proof request | Ethereum settlement |
| --- | --- | --- |
| Isolated | [Succinct](https://explorer.succinct.xyz/request/0x1e13d25cfe48122807786d9f16d2afeb62a6c63a33211f094d10af7da28962f2) | [Receipt](https://etherscan.io/tx/0xaf73ece3a9d7da7b5489650c1f58fd3cec8442212aa0d2a855cd6dcff0ee446d) |
| Parallel 1 | [Succinct](https://explorer.succinct.xyz/request/0x5c40a1d2c4f6ece01cd2f1eea85c12e62a321224eacaca678eb2a5f590662677) | [Receipt](https://etherscan.io/tx/0x5aee4e76fe704d666548c03b031ea01315feb397b60cb1cfe06cbcf8fdd6ed3c) |
| Parallel 2 | [Succinct](https://explorer.succinct.xyz/request/0x13faf79e648069254e4f09c174e2d1336df89a77f2a38ec016d697168dffdfe5) | [Receipt](https://etherscan.io/tx/0x5ac9e903b3448474add9eb5df399ebf9ad7f02808541ced66f46c9172daa77f0) |
| Parallel 3 | [Succinct](https://explorer.succinct.xyz/request/0x7c2891780d56d280de6614b14488f3c1db0aeed98b9409b6380ead2d781e56c9) | [Receipt](https://etherscan.io/tx/0xb3275668019a4b9a1f58ed3e28a0edc462dba4f65ed4c4210e8fd16d813b26b2) |
| Parallel 4 | [Succinct](https://explorer.succinct.xyz/request/0xabbb13418c3b63140a7faf782cac17f4fabb9d6378bf224af8c6e87bdeeb9bc4) | [Receipt](https://etherscan.io/tx/0xbfad75ac80c55f55f079e410a5c68c02737ee8994054e4751c283c69f7414a06) |

## Operating decisions and remaining launch work

The accepted Ethereum arrangement uses the two user-supplied Chainstack routes.
The operator accepted their privacy properties; the tests do not prove privacy or
independent infrastructure. The verified Monero setup uses Kowalski as primary,
Cake and Chad as relays, validated TLS and official wallet 0.18.5.4. Restricted
RPCs are supported by local RandomX hashing. The test fault proxy is stopped and
the wallet has direct provider access.

The agreed monitoring model is local logs/status, durable bidding halts and
systemd restarts. **No external notifications are required or configured.**
Restored connectivity or a service restart does not acknowledge a bidding halt.

The November rehearsals left the dedicated production solver for a separate
rollout. That rollout includes funding the solver, configuring its pricing and
capacity for the website's quotes and size limit, and enabling bidding. The
rehearsal used test budgets with the ETH profitability check disabled.

Independent outside review remains deferred. It is strongly recommended before
large amounts of real funds are risked, not required before real-fund deployment.
Dependency findings belong in the solver's [security reference](https://github.com/chainjump/chainjump-solver/blob/main/SECURITY.md#dependency-advisories); an advisory
match is distinct from a demonstrated exploit or an operator-imposed launch gate.
No clean full dependency audit or independent-audit claim is made. The website's
production-only npm audit was clean; build-tool findings remain visible in the raw
audit and are not erased by this documentation cleanup.

Public evidence remains under [release-evidence](release-evidence/), including the
original failed attempts. Older narrative reports remain in Git history. Preserve
those identities and outcomes; they do not describe the current deployment.

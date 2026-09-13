---
title: "Sources and verification"
description: "Source snapshots, verification scope, terminology, and maintenance rules for these AI-generated docs."
sidebar:
  order: 5
---

The **AI-generated documentation** is checked against the implementation and release records listed below, with source links on each AI-generated article. The [IMPORTANT page for solver operators](/solvers/important/) and the [Bug bounty placeholder](/bug-bounty/) contain human-provided text and are labeled **Human-generated**. The introduction intentionally contains only “Coming soon” and has no authorship label.

## Reviewed source snapshots

The links use full commit IDs rather than moving branch names. Some repositories are private; viewing their source requires authorized GitHub access.

| Repository | Revision | Scope |
| --- | --- | --- |
| [chainjump](https://github.com/chainjump/chainjump/tree/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f) | `f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f` | v0.5 contract, guest, specification, security model, artifacts and validation |
| [chainjump-solver](https://github.com/chainjump/chainjump-solver/tree/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e) | `f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e` | Latest reviewed solver core, SP1 adapter, configuration and operations |
| [randomx-sp1](https://github.com/chainjump/randomx-sp1/tree/957851b4b16a961c350cb45dab11f5409bcda407) | `957851b4b16a961c350cb45dab11f5409bcda407` | v0.1.1 RandomX implementation and validation |
| [chainjump-deployment-test](https://github.com/chainjump/chainjump-deployment-test/tree/2787e04b9768c410c24fc5c7f6d0601c8c961af4) | `2787e04b9768c410c24fc5c7f6d0601c8c961af4` | Deployment/test orchestration and explicitly pinned historical revisions |
| [chainjump-website](https://github.com/chainjump/chainjump-website/tree/8131bff219560a0c937d2de388f23b12aaa8c244) | `8131bff219560a0c937d2de388f23b12aaa8c244` | Application, read API and deployment fixture before this documentation change |

## How correctness was checked

The documentation distinguishes immutable contract rules, the guest predicate, deployed values, current website behavior, and example solver policies. It does not present illustrative prices, operator budgets, historical proof fees, or harness difficulty settings as live defaults.

`docs/source-snapshot.json` records each cited file's repository, revision, and SHA-256. `npm run docs:verify-sources` verifies those pinned Git objects locally, checks citation coverage, checks complete contract event/error and example-configuration coverage, compares key deployment/release identifiers, and evaluates the documented amount, timing, probability, target, and ABI examples.

Static release validation checks attribution, the blank introduction, internal routes/anchors, required assets, and CSP hashes. Browser checks exercise search, hierarchical navigation, responsive layout, and the introduction exception under the production security policy.

A dated read-only Ethereum observation additionally compared the deployed code and immutable parameters to the website fixture; see [mainnet deployment](/reference/deployment/). It used one configured provider and did not submit a transaction or paid proof request.

## Security terminology

“Monero-equivalent work” describes **expected RandomX search effort at the corresponding numeric difficulty**, under the protocol's hardness assumption. Honest solvers reuse work already performed by miners and do no new mining. They still pay for ordinary transaction handling and proof generation.

The statement of computational security is separate from a claim that every other Monero consensus rule is verified inside the guest. The [security model](/security/trust-model/) and [proof specification](/proofs/payment/) define the exact checks and assumptions. Work sharing and the value covered by a threshold also matter to economic security.

These checks improve traceability and catch implementation/documentation mismatches. They are not an independent audit, a proof that the code has no bugs, or a guarantee of profitability or uninterrupted operation. The reviewed repositories do not supply an independent comprehensive audit report.

## Keeping the docs current

When a source change affects behavior, review the relevant prose and examples, update the pinned revision/file digests, and rerun source and rendered-site validation. Do not update a source pin merely to silence a mismatch. Review contract, program-key, and deployment changes together.

Treat validation reports as revision-specific. The harness pins an older solver than the current solver snapshot above; old v0.4 proofs do not verify the v0.5 guest. Fresh documentation checks do not mean all historical Rust, Foundry, network, or live-funds tests were rerun.

## Sources

- [chainjump · SPECIFICATION.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/SPECIFICATION.md)
- [chainjump · SECURITY.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/SECURITY.md)
- [chainjump · artifacts/MANIFEST.json](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/artifacts/MANIFEST.json)
- [chainjump-deployment-test · revisions.toml](https://github.com/chainjump/chainjump-deployment-test/blob/2787e04b9768c410c24fc5c7f6d0601c8c961af4/revisions.toml)

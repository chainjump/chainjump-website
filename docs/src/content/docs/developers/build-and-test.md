---
title: "Build, test, and proof evidence"
description: "Repository layout, pinned toolchains, useful validation commands, and the limits of retained release evidence."
sidebar:
  order: 1
---

The protocol, RandomX implementation, solver, website, and deployment harness have separate repositories under the Chainjump organization. Keep adjacent protocol/solver checkouts at compatible revisions; see [source snapshots](/reference/sources/).

## Protocol validation

The protocol workspace pins Rust **1.97.1** and SP1 **6.3.1**. From `chainjump`:

```sh
cargo fmt --all -- --check
cargo test --workspace --locked
cargo clippy --workspace --all-targets --locked -- -D warnings
```

The Solidity sources are under `contracts/`, with `foundry.toml` in the repository root. The release uses Solidity **0.8.35**, via-IR, Prague, and optimizer runs **10,000**. Its recorded Foundry version is **1.7.1**.

Run these from the protocol repository root:

```sh
forge test
forge lint
```

Tests cover witness framing and mutations, output authentication, tree shape, block links, target arithmetic, ABI identity, contract transitions, payout/refund behavior, and replay protection. Read the pinned validation notes for which suites use real RandomX, deterministic structural callbacks, local verifier checks, or a mainnet fork.

## Rebuild the parent guest

Place the pinned `chainjump` and `randomx-sp1` checkouts beside one another. From the protocol repository, with the pinned SP1 toolchain and Docker installed:

```sh
rebuild_dir="$(mktemp -d)"
cargo prove build --docker --tag v6.3.1 --locked \
  --workspace-directory "$(cd .. && pwd)" \
  -p chainjump-program --output-directory "$rebuild_dir"
sha256sum "$rebuild_dir/chainjump-program"
cargo prove vkey --elf "$rebuild_dir/chainjump-program"
```

Compare the resulting ELF and key to the [public-values reference](/proofs/public-values/) and artifact manifest. The manifest records two byte-identical Docker builds. A different parent ELF must not inherit the old verification key merely because it imports the same RandomX dependency.

Native execution of the full RandomX guest is resource intensive. The release witness observed **6,467,340,508 cycles** and **7,818,182,372 PGU**. These are measurements of that witness and release, not upper bounds for arbitrary accepted inputs.

## Solver and website checks

From `chainjump-solver`, `cargo test --locked` covers default workspace members, which are the core crate only. Include the adapter explicitly through workspace validation:

```sh
cargo fmt --all -- --check
cargo test --workspace --locked
cargo clippy --workspace --all-targets --locked -- -D warnings
```

From `chainjump-website`, Node.js 22.13+ is required. Install locked dependencies, build both sites, and run relevant checks:

```sh
npm ci
npm run validate
npx tsc --project docs/tsconfig.json --noEmit
npm run docs:verify-sources
npm run test:e2e
```

Install Playwright's Chromium separately when needed. Source verification requires the pinned sibling repositories; ordinary static build validation does not require private source access.

## Retained proof evidence

The v0.5 manifest records one current-program request fulfilled on **2026-09-06**, with local SP1 verification, two-provider mainnet gateway calls, and production settlement fork tests. Its retained SDK proof is 2,046 bytes, converted EVM proof 356 bytes, and public journal 352 bytes. These are artifact observations, not generic size rules enforced for every downloaded SDK body.

The recorded requester balance decrease was **0.416666007818182372 PROVE**. Network settlement was still marked unsettled at evidence capture, so this is historical observed balance evidence, not a finalized fee schedule or current quote.

Archived v0.4 and earlier proofs use different guest identities and do not verify the current program. The deployment harness also pins an older solver revision than the latest solver documented here; do not present its historical results as tests of every subsequent solver change.

These documentation checks verify source-backed statements, arithmetic, labels, rendering, and navigation. They do not rerun a paid proving job or substitute for an independent security audit.

## Sources

- [chainjump · docs/VALIDATION.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/docs/VALIDATION.md)
- [chainjump · docs/PROVENANCE.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/docs/PROVENANCE.md)
- [chainjump · artifacts/MANIFEST.json](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/artifacts/MANIFEST.json)
- [chainjump · rust-toolchain.toml](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/rust-toolchain.toml)
- [chainjump · foundry.toml](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/foundry.toml)
- [chainjump-solver · Cargo.toml](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/Cargo.toml)
- [chainjump-solver · docs/VALIDATION.md](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/docs/VALIDATION.md)
- [chainjump-website · package.json](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/package.json)
- [chainjump-deployment-test · revisions.toml](https://github.com/chainjump/chainjump-deployment-test/blob/2787e04b9768c410c24fc5c7f6d0601c8c961af4/revisions.toml)

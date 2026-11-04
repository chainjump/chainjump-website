---
title: "Build and test"
description: "Toolchains and commands for building and validating the protocol, solver, website, and docs."
sidebar:
  order: 1
---

Keep the protocol, solver, and RandomX repositories in adjacent directories at compatible reviewed revisions. The source links below pin the versions documented here.

## Toolchains

| Component | Version |
| --- | --- |
| Rust | 1.97.1 |
| SP1 | 6.3.1 |
| Solidity | 0.8.35, via-IR, Prague, 10,000 optimizer runs |
| Recorded Foundry release | 1.7.1 |
| Website Node.js | 24.22.2 (`.nvmrc`); minimum supported releases: 22.23.4, 24.22.1, 26.12.1 |

## Protocol and solver checks

From each Rust repository:

```sh
cargo fmt --all -- --check
cargo test --workspace --locked
cargo clippy --workspace --all-targets --locked -- -D warnings
```

Use `--workspace` to include the solver's SP1 adapter. From the protocol repository root, also run:

```sh
forge test
forge lint
```

## Rebuild the parent guest

With Docker and the pinned SP1 toolchain installed, run from `chainjump`:

```sh
rebuild_dir="$(mktemp -d)"
cargo prove build --docker --tag v6.3.1 --locked \
  --workspace-directory "$(cd .. && pwd)" \
  -p chainjump-program --output-directory "$rebuild_dir"
sha256sum "$rebuild_dir/chainjump-program"
cargo prove vkey --elf "$rebuild_dir/chainjump-program"
```

Compare the ELF and key with the [release identities](/proofs/public-values/#release-identity). The manifest records two identical Docker builds. Historical proof costs and test results belong to their recorded revisions; consult the validation and provenance sources below.

## Website checks

From `chainjump-website`, with Playwright Chromium installed:

```sh
npm ci
npm run validate
npx tsc --project docs/tsconfig.json --noEmit
npm run test:e2e
```

## Documentation validation

```sh
npm run docs:verify-sources
```

This checks pinned file hashes, citations, contract/configuration coverage, identities, and arithmetic/ABI examples. It requires the sibling source repositories. Static and browser checks cover links, redirects, labels, and rendering. The repository README documents source-review and publication procedures; these checks do not constitute an independent protocol audit.

## Sources

- [chainjump · docs/VALIDATION.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/docs/VALIDATION.md)
- [chainjump · docs/PROVENANCE.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/docs/PROVENANCE.md)
- [chainjump · artifacts/MANIFEST.json](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/artifacts/MANIFEST.json)
- [chainjump · rust-toolchain.toml](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/rust-toolchain.toml)
- [chainjump · foundry.toml](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/foundry.toml)
- [chainjump-solver · Cargo.toml](https://github.com/chainjump/chainjump-solver/blob/c8c6f1f7b0128ff00db473cd5c03ebcd52b78857/Cargo.toml)
- [chainjump-solver · docs/VALIDATION.md](https://github.com/chainjump/chainjump-solver/blob/c8c6f1f7b0128ff00db473cd5c03ebcd52b78857/docs/VALIDATION.md)
- [chainjump-website · package.json](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/package.json)
- [chainjump-deployment-test · revisions.toml](https://github.com/chainjump/chainjump-deployment-test/blob/2787e04b9768c410c24fc5c7f6d0601c8c961af4/revisions.toml)

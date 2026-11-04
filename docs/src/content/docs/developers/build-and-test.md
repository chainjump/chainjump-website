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
| SP1 | 6.10.0 |
| Solidity | 0.8.35, via-IR, Prague, 10,000 optimizer runs |
| Recorded Foundry release | 1.7.1 |
| Website Node.js | 22.13+ |

## Protocol and solver checks

From each Rust repository:

```sh
cargo fmt --all -- --check
cargo test --release --workspace --locked
cargo clippy --release --workspace --all-targets --locked -- -D warnings
```

Use `--workspace` to include the solver's SP1 adapter. From the protocol repository root, also run:

```sh
forge test --threads 1 --no-match-contract SP1GatewayForkTest
forge lint
```

Sibling Rust repositories share intermediates in `../.cargo-build`; final executables remain in each repository’s `target/`. Incremental builds and development/test debug information are disabled. Use one Cargo job on memory-constrained hosts, and do not export `CARGO_BUILD_BUILD_DIR` globally: SP1’s native executor runs a nested Cargo build.

## Rebuild the parent guest

With Docker and the pinned SP1 toolchain installed, run from `chainjump`:

```sh
rebuild_dir="$(mktemp -d)"
cargo prove build --docker --tag v6.10.0 --no-docker-cache --locked \
  --workspace-directory "$(cd .. && pwd)" \
  -p chainjump-program --binaries chainjump-program --output-directory "$rebuild_dir"
sha256sum "$rebuild_dir/chainjump-program"
SP1_PROVER=light cargo prove vkey --elf "$rebuild_dir/chainjump-program"
```

Compare the ELF and key with the [release identities](/proofs/public-values/#release-identity). The manifest records two identical Docker builds. Older guest/proof bundles have been removed. Fresh network proof and gateway validation remain pending for this guest; the upgrade used offline build, execution and key-derivation checks only.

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

- [chainjump · docs/VALIDATION.md](https://github.com/chainjump/chainjump/blob/e8ae36295a0ccc82c122486efdae737fce7be64a/docs/VALIDATION.md)
- [chainjump · docs/PROVENANCE.md](https://github.com/chainjump/chainjump/blob/e8ae36295a0ccc82c122486efdae737fce7be64a/docs/PROVENANCE.md)
- [chainjump · artifacts/MANIFEST.json](https://github.com/chainjump/chainjump/blob/e8ae36295a0ccc82c122486efdae737fce7be64a/artifacts/MANIFEST.json)
- [chainjump · rust-toolchain.toml](https://github.com/chainjump/chainjump/blob/e8ae36295a0ccc82c122486efdae737fce7be64a/rust-toolchain.toml)
- [chainjump · foundry.toml](https://github.com/chainjump/chainjump/blob/e8ae36295a0ccc82c122486efdae737fce7be64a/foundry.toml)
- [chainjump-solver · Cargo.toml](https://github.com/chainjump/chainjump-solver/blob/5dbaec389ebc23942b2a078d0e19e40a45c18593/Cargo.toml)
- [chainjump-solver · docs/VALIDATION.md](https://github.com/chainjump/chainjump-solver/blob/5dbaec389ebc23942b2a078d0e19e40a45c18593/docs/VALIDATION.md)
- [chainjump-website · package.json](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/package.json)
- [chainjump-deployment-test · revisions.toml](https://github.com/chainjump/chainjump-deployment-test/blob/5ee862c5090984d4abcc222b58dc9b58a3fc6546/revisions.toml)

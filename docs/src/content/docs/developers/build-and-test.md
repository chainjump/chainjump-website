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
forge test --threads 1
forge lint
```

## Rebuild the parent guest

With Docker and the pinned SP1 toolchain installed, run from `chainjump`:

```sh
rebuild_dir="$(mktemp -d)"
cargo prove build --docker --tag v6.10.0 --locked \
  --workspace-directory "$(cd .. && pwd)" \
  -p chainjump-program --output-directory "$rebuild_dir"
sha256sum "$rebuild_dir/chainjump-program"
cargo prove vkey --elf "$rebuild_dir/chainjump-program"
```

Compare the ELF and key with the [release identities](/proofs/public-values/#release-identity). The release evidence records a clean locked Docker reproduction of the retained ELF. Historical proof costs and test results belong to their recorded revisions; consult the validation and provenance sources below.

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

- [chainjump · docs/VALIDATION.md](https://github.com/chainjump/chainjump/blob/f15a5a5b7409d968e8c10b6382ae7f2ced364870/docs/VALIDATION.md)
- [chainjump · docs/PROVENANCE.md](https://github.com/chainjump/chainjump/blob/f15a5a5b7409d968e8c10b6382ae7f2ced364870/docs/PROVENANCE.md)
- [chainjump · artifacts/MANIFEST.json](https://github.com/chainjump/chainjump/blob/f15a5a5b7409d968e8c10b6382ae7f2ced364870/artifacts/MANIFEST.json)
- [chainjump · rust-toolchain.toml](https://github.com/chainjump/chainjump/blob/f15a5a5b7409d968e8c10b6382ae7f2ced364870/rust-toolchain.toml)
- [chainjump · foundry.toml](https://github.com/chainjump/chainjump/blob/f15a5a5b7409d968e8c10b6382ae7f2ced364870/foundry.toml)
- [chainjump-solver · Cargo.toml](https://github.com/chainjump/chainjump-solver/blob/0bb34f0d3fd418c36b91765dd83fd08fb7a461bc/Cargo.toml)
- [chainjump-solver · docs/VALIDATION.md](https://github.com/chainjump/chainjump-solver/blob/0bb34f0d3fd418c36b91765dd83fd08fb7a461bc/docs/VALIDATION.md)
- [chainjump-website · package.json](https://github.com/chainjump/chainjump-website/blob/8f45c294038749ae88a79f420c1c22717c34d58d/package.json)
- [chainjump-deployment-test · revisions.toml](https://github.com/chainjump/chainjump-deployment-test/blob/3d2d66d6c080c5b8e82bc130448c36120fe42b0a/revisions.toml)

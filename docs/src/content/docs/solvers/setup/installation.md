---
title: "Install and run a solver"
description: "Prepare dedicated accounts, pinned binaries, private RPC access, and durable state for the continuous solver."
sidebar:
  order: 1
---

Read [IMPORTANT](/solvers/important/) before operating a solver. Starting `run` can spend **ETH, XMR, and PROVE**.

## Prerequisites

Use one host and one active process with dedicated Ethereum and SP1 identities, Monero wallet account **0**, and durable state. Other programs must not spend from those identities.

Provide:

- An Ethereum EOA with no deployed code, enough ETH for bonds/gas, and private services meeting the [RPC requirements](/solvers/setup/rpc-requirements/).
- A trusted synchronized Monero mainnet daemon, two distinct fallback propagation hosts, and authenticated loopback wallet RPC. Configure the wallet's own daemon consistently.
- Mature spendable XMR outputs, a funded Succinct mainnet requester, and a reviewed nonempty prover whitelist.
- Private storage supporting atomic replacement and file/directory `fsync`.

## Build the pinned workspace

Use Rust **1.97.1** and adjacent checkouts:

```sh
git clone git@github.com:chainjump/randomx-sp1.git
git clone git@github.com:chainjump/chainjump.git
git clone git@github.com:chainjump/chainjump-solver.git
cd randomx-sp1
git checkout 957851b4b16a961c350cb45dab11f5409bcda407
cd ../chainjump
git checkout f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f
cd ../chainjump-solver
git checkout c8c6f1f7b0128ff00db473cd5c03ebcd52b78857
cargo build --release --locked -p chainjump-solver-sp1 --bins
```

The SP1 adapter builds both executables and embeds the reviewed program-key artifact.

## Configure and start

```sh
umask 077
mkdir -p state
cp config/example.toml config/solver.toml
```

Replace all placeholders using the [deployment reference](/reference/deployment/). Review [configuration](/solvers/setup/configuration/) budgets and paths. Secret files must be regular owner-only files, such as `0600`; use a private state directory such as `0700`. Relative paths use the process working directory.

```sh
./target/release/chainjump-solver --config config/solver.toml init-state
./target/release/chainjump-solver --config config/solver.toml check-config
./target/release/chainjump-prover --config config/solver.toml account
./target/release/chainjump-solver --config config/solver.toml run
```

Run `init-state` once for a fresh state directory; it refuses to overwrite existing
state and must not be included in restart commands.

`check-config` is offline; `account` checks the requester through the network. Supervise the single runner and [monitor it](/solvers/operations/monitoring/). Do not use `SP1_CIRCUIT_MODE=dev` or the deployment-test hold flag.

## Upgrades

Stop the runner before manual commands or configuration changes. Preserve deployment, identities, guest, and state for active obligations; restart through [recovery](/solvers/operations/recovery/).

Drain obligations before changing deployment or guest. Update runtime attestation, deployment block, guest artifact, and requester settings together, and check that the new release can recover existing records. Never overwrite newer state with an old backup without reconciling external activity.

## Sources

- [chainjump-solver · README.md](https://github.com/chainjump/chainjump-solver/blob/c8c6f1f7b0128ff00db473cd5c03ebcd52b78857/README.md)
- [chainjump-solver · Cargo.toml](https://github.com/chainjump/chainjump-solver/blob/c8c6f1f7b0128ff00db473cd5c03ebcd52b78857/Cargo.toml)
- [chainjump-solver · rust-toolchain.toml](https://github.com/chainjump/chainjump-solver/blob/c8c6f1f7b0128ff00db473cd5c03ebcd52b78857/rust-toolchain.toml)
- [chainjump-solver · crates/sp1/src/main.rs](https://github.com/chainjump/chainjump-solver/blob/c8c6f1f7b0128ff00db473cd5c03ebcd52b78857/crates/sp1/src/main.rs)
- [chainjump-solver · crates/sp1/src/bin/prover.rs](https://github.com/chainjump/chainjump-solver/blob/c8c6f1f7b0128ff00db473cd5c03ebcd52b78857/crates/sp1/src/bin/prover.rs)
- [chainjump-solver · docs/ASSUMPTIONS.md](https://github.com/chainjump/chainjump-solver/blob/c8c6f1f7b0128ff00db473cd5c03ebcd52b78857/docs/ASSUMPTIONS.md)
- [chainjump-solver · docs/DEPLOYMENT_CHECKLIST.md](https://github.com/chainjump/chainjump-solver/blob/c8c6f1f7b0128ff00db473cd5c03ebcd52b78857/docs/DEPLOYMENT_CHECKLIST.md)

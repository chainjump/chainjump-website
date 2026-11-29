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
- A trusted synchronized Monero mainnet daemon, two separately hosted trusted recovery relays, and authenticated loopback wallet RPC. All daemon endpoints must pass witness-data qualification; configure the wallet's public TLS CA bundle.
- Mature spendable XMR outputs, a funded Succinct mainnet requester, and a reviewed nonempty prover whitelist.
- Private storage supporting atomic replacement and file/directory `fsync`.

## Build the pinned workspace

Use Rust **1.97.1** and adjacent checkouts:

```sh
git clone git@github.com:chainjump/chainjump.git
git clone git@github.com:chainjump/chainjump-solver.git
git clone git@github.com:chainjump/randomx-sp1.git
git -C chainjump checkout fa9ee4cb7c37ffb76eb20be6e1ce6b952c0edc50
git -C chainjump-solver checkout 46a5e1f9b154494a62f5d8f767b1631a41686ad9
git -C randomx-sp1 checkout af41b2c51b19d7a540ecbae781ad24ed569900d8
cd chainjump-solver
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

Drain and retire the old state domain before changing deployment or guest. Earlier-release state and witness data are unsupported. Update runtime attestation, deployment block, guest artifact and requester settings together, then initialize a new isolated state directory. Never overwrite newer state with an old backup without reconciling external activity.

## Sources

- [chainjump-solver · README.md](https://github.com/chainjump/chainjump-solver/blob/2afa3d70efc062eda276a4b0d49ade611a851c23/README.md)
- [chainjump-solver · Cargo.toml](https://github.com/chainjump/chainjump-solver/blob/2afa3d70efc062eda276a4b0d49ade611a851c23/Cargo.toml)
- [chainjump-solver · rust-toolchain.toml](https://github.com/chainjump/chainjump-solver/blob/2afa3d70efc062eda276a4b0d49ade611a851c23/rust-toolchain.toml)
- [chainjump-solver · crates/sp1/src/main.rs](https://github.com/chainjump/chainjump-solver/blob/2afa3d70efc062eda276a4b0d49ade611a851c23/crates/sp1/src/main.rs)
- [chainjump-solver · crates/sp1/src/bin/prover.rs](https://github.com/chainjump/chainjump-solver/blob/2afa3d70efc062eda276a4b0d49ade611a851c23/crates/sp1/src/bin/prover.rs)
- [chainjump-solver · docs/ASSUMPTIONS.md](https://github.com/chainjump/chainjump-solver/blob/2afa3d70efc062eda276a4b0d49ade611a851c23/docs/ASSUMPTIONS.md)
- [chainjump-solver · docs/DEPLOYMENT_CHECKLIST.md](https://github.com/chainjump/chainjump-solver/blob/2afa3d70efc062eda276a4b0d49ade611a851c23/docs/DEPLOYMENT_CHECKLIST.md)

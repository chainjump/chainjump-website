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

Run the setup as root. Use Rust **1.97.1** and adjacent checkouts at the revisions
from the November 29 mainnet run.

```sh
git clone git@github.com:chainjump/chainjump.git
git clone git@github.com:chainjump/chainjump-solver.git
git clone git@github.com:chainjump/randomx-sp1.git
git -C chainjump checkout --detach f15a5a5b7409d968e8c10b6382ae7f2ced364870
git -C chainjump-solver checkout --detach 9371e74ffcd9f387ec0f19c655a4b66cfa88e531
git -C randomx-sp1 checkout --detach af41b2c51b19d7a540ecbae781ad24ed569900d8
cd chainjump-solver
cargo build --release --locked -p chainjump-solver-sp1 --bins
```

The SP1 adapter builds both executables and embeds the reviewed program-key artifact.

## Configure and start

For the systemd service installation, follow `docs/FRESH_DEPLOYMENT.md` on the solver repository’s
default branch. It includes the shared contract binding, Monero wallet RPC configuration
and systemd startup instructions. [Solver repository documentation](https://github.com/chainjump/chainjump-solver#documentation)

```sh
umask 077
mkdir -p state
cp config/example.toml config/solver.toml
```

Fill in the shared contract values and your own RPCs, credentials and budgets.
Relative paths use the solver working directory. [Deployment reference](/reference/deployment/) · [Configuration](/solvers/setup/configuration/)

For a foreground installation, use the following commands.

```sh
./target/release/chainjump-solver --config config/solver.toml check-config
./target/release/chainjump-solver --config config/solver.toml init-state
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

- [chainjump-solver · README.md](https://github.com/chainjump/chainjump-solver/blob/9371e74ffcd9f387ec0f19c655a4b66cfa88e531/README.md)
- [chainjump-solver · Cargo.toml](https://github.com/chainjump/chainjump-solver/blob/9371e74ffcd9f387ec0f19c655a4b66cfa88e531/Cargo.toml)
- [chainjump-solver · rust-toolchain.toml](https://github.com/chainjump/chainjump-solver/blob/9371e74ffcd9f387ec0f19c655a4b66cfa88e531/rust-toolchain.toml)
- [chainjump-solver · crates/sp1/src/main.rs](https://github.com/chainjump/chainjump-solver/blob/9371e74ffcd9f387ec0f19c655a4b66cfa88e531/crates/sp1/src/main.rs)
- [chainjump-solver · crates/sp1/src/bin/prover.rs](https://github.com/chainjump/chainjump-solver/blob/9371e74ffcd9f387ec0f19c655a4b66cfa88e531/crates/sp1/src/bin/prover.rs)
- [chainjump-solver · docs/ASSUMPTIONS.md](https://github.com/chainjump/chainjump-solver/blob/9371e74ffcd9f387ec0f19c655a4b66cfa88e531/docs/ASSUMPTIONS.md)
- [chainjump-solver · docs/OPERATIONS.md](https://github.com/chainjump/chainjump-solver/blob/9371e74ffcd9f387ec0f19c655a4b66cfa88e531/docs/OPERATIONS.md)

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
git checkout a51cbed4e364e0a346e9e3f1c48e7468757d081b
cd ../chainjump
git checkout e8ae36295a0ccc82c122486efdae737fce7be64a
cd ../chainjump-solver
git checkout 5dbaec389ebc23942b2a078d0e19e40a45c18593
cargo build --release --locked -p chainjump-solver-sp1 --bins
```

The SP1 adapter builds both executables and embeds the reviewed SP1 6.10.0 program-key artifact. Fresh proof and gateway validation remain pending. This candidate requires a new deployment with its exact guest key; it cannot operate the older immutable deployment listed in the deployment reference.

## Configure and start

```sh
umask 077
mkdir -p state
cp config/example.toml config/solver.toml
```

After fresh proof validation and a matching new deployment, replace all placeholders with that deployment's attested values. The [deployment reference](/reference/deployment/) describes the older deployment and the fields to record. Review [configuration](/solvers/setup/configuration/) budgets and paths. Secret files must be regular owner-only files, such as `0600`; use a private state directory such as `0700`. Relative paths use the process working directory.

```sh
./target/release/chainjump-solver --config config/solver.toml init-state
./target/release/chainjump-solver --config config/solver.toml check-config
./target/release/chainjump-prover --config config/solver.toml account
./target/release/chainjump-solver --config config/solver.toml run
```

Run `init-state` once when creating a fresh solver state directory; never include it in a restart command. It refuses to overwrite existing state. `check-config` is offline; `account` checks the requester through the network. Supervise the single runner and [monitor it](/solvers/operations/monitoring/). Do not use `SP1_CIRCUIT_MODE=dev` or the deployment-test hold flag.

## Upgrades

Stop the runner before manual commands or configuration changes. Preserve deployment, identities, guest, and state for active obligations; restart through [recovery](/solvers/operations/recovery/).

Drain obligations before changing deployment or guest. Update runtime attestation, deployment block, guest artifact, and requester settings together, and check that the new release can recover existing records. Never overwrite newer state with an old backup without reconciling external activity.

## Sources

- [chainjump-solver · README.md](https://github.com/chainjump/chainjump-solver/blob/5dbaec389ebc23942b2a078d0e19e40a45c18593/README.md)
- [chainjump-solver · Cargo.toml](https://github.com/chainjump/chainjump-solver/blob/5dbaec389ebc23942b2a078d0e19e40a45c18593/Cargo.toml)
- [chainjump-solver · rust-toolchain.toml](https://github.com/chainjump/chainjump-solver/blob/5dbaec389ebc23942b2a078d0e19e40a45c18593/rust-toolchain.toml)
- [chainjump-solver · crates/sp1/src/main.rs](https://github.com/chainjump/chainjump-solver/blob/5dbaec389ebc23942b2a078d0e19e40a45c18593/crates/sp1/src/main.rs)
- [chainjump-solver · crates/sp1/src/bin/prover.rs](https://github.com/chainjump/chainjump-solver/blob/5dbaec389ebc23942b2a078d0e19e40a45c18593/crates/sp1/src/bin/prover.rs)
- [chainjump-solver · docs/ASSUMPTIONS.md](https://github.com/chainjump/chainjump-solver/blob/5dbaec389ebc23942b2a078d0e19e40a45c18593/docs/ASSUMPTIONS.md)
- [chainjump-solver · docs/DEPLOYMENT_CHECKLIST.md](https://github.com/chainjump/chainjump-solver/blob/5dbaec389ebc23942b2a078d0e19e40a45c18593/docs/DEPLOYMENT_CHECKLIST.md)

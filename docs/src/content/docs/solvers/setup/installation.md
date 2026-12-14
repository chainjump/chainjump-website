---
title: "Install and run a solver"
description: "Build and update the solver from main, configure private RPC access, and preserve state across restarts."
sidebar:
  order: 1
---

Read [IMPORTANT](/solvers/important/) before operating a solver. Starting `run` can spend **ETH, XMR, and PROVE**.

For an existing installation, skip to [Upgrades](#upgrades) to pull `main` and rebuild.

## Prerequisites

Use one host and one active process with dedicated Ethereum and SP1 identities, Monero wallet account **0**, and durable state. Other programs must not spend from those identities.

Before starting, check that you have everything listed below.

- An Ethereum EOA with no deployed code, enough ETH for bonds/gas, and private services meeting the [RPC requirements](/solvers/setup/rpc-requirements/).
- A trusted synchronized Monero mainnet daemon, two separately hosted trusted recovery relays, and authenticated loopback wallet RPC. All daemon endpoints must pass witness-data qualification; configure the wallet's public TLS CA bundle.
- Mature spendable XMR outputs, a funded Succinct mainnet requester, and a reviewed nonempty prover whitelist.
- Private storage supporting atomic replacement and file/directory `fsync`.

## Build the solver from main

Use Rust **1.97.1** and run these commands as root. The solver tracks `main`.
Keep the protocol and RandomX at the revisions below. The November 29 mainnet
run verified solver `9371e74`. Later commits on `main` were outside that run.

```sh
mkdir -p /srv/chainjump
cd /srv/chainjump
git clone --branch main git@github.com:chainjump/chainjump-solver.git
git clone --no-checkout git@github.com:chainjump/chainjump.git
git clone --no-checkout git@github.com:chainjump/randomx-sp1.git
git -C chainjump checkout --detach f15a5a5b7409d968e8c10b6382ae7f2ced364870
git -C randomx-sp1 checkout --detach af41b2c51b19d7a540ecbae781ad24ed569900d8
cd chainjump-solver
cargo build --release --locked -p chainjump-solver-sp1 --bins
```

The SP1 adapter builds both executables and embeds the reviewed program-key artifact.

## Configure and start

For systemd, follow [`docs/FRESH_DEPLOYMENT.md`](https://github.com/chainjump/chainjump-solver/blob/49542033274110bbb7086557ef820d3cf86b9741/docs/FRESH_DEPLOYMENT.md)
in your solver checkout. It includes the shared contract
binding, Monero wallet RPC configuration and service setup.

For a foreground installation, prepare a new configuration file.

```sh
umask 077
mkdir -p state
cp config/example.toml config/solver.toml
```

Fill in the shared contract values and your own RPCs, credentials and budgets.
Relative paths use the solver working directory. [Deployment reference](/reference/deployment/) · [Configuration](/solvers/setup/configuration/)

Check the configuration and initialize the new solver before starting it.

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

Let outstanding swaps finish and stop the runner before updating. For the same
deployment and guest, keep your configuration, wallet, keys, state file and
sibling `.artifacts` directory. **Do not repeat `init-state`.**

Run these commands from your existing `chainjump-solver` directory. The first
command also switches a detached checkout from an earlier installation to `main`.

```sh
git switch main &&
git pull --ff-only origin main &&
cargo build --release --locked -p chainjump-solver-sp1 --bins &&
./target/release/chainjump-solver --config config/solver.toml check-config
```

Restart your service or foreground runner only after all four commands succeed.
If you still have active obligations, follow [recovery](/solvers/operations/recovery/)
with the matching build before upgrading.

### Changing the deployment or guest

Drain and retire the old state domain before changing deployment or guest. State and witness data from the previous deployment or guest are unsupported. Update runtime attestation, deployment block, guest artifact and requester settings together, then initialize a new isolated state directory. Never overwrite newer state with an old backup without reconciling external activity.

## Sources

- [chainjump-solver · docs/FRESH_DEPLOYMENT.md](https://github.com/chainjump/chainjump-solver/blob/49542033274110bbb7086557ef820d3cf86b9741/docs/FRESH_DEPLOYMENT.md)
- [chainjump-solver · README.md](https://github.com/chainjump/chainjump-solver/blob/49542033274110bbb7086557ef820d3cf86b9741/README.md)
- [chainjump-solver · Cargo.toml](https://github.com/chainjump/chainjump-solver/blob/49542033274110bbb7086557ef820d3cf86b9741/Cargo.toml)
- [chainjump-solver · rust-toolchain.toml](https://github.com/chainjump/chainjump-solver/blob/49542033274110bbb7086557ef820d3cf86b9741/rust-toolchain.toml)
- [chainjump-solver · crates/sp1/src/main.rs](https://github.com/chainjump/chainjump-solver/blob/49542033274110bbb7086557ef820d3cf86b9741/crates/sp1/src/main.rs)
- [chainjump-solver · crates/sp1/src/bin/prover.rs](https://github.com/chainjump/chainjump-solver/blob/49542033274110bbb7086557ef820d3cf86b9741/crates/sp1/src/bin/prover.rs)
- [chainjump-solver · docs/ASSUMPTIONS.md](https://github.com/chainjump/chainjump-solver/blob/49542033274110bbb7086557ef820d3cf86b9741/docs/ASSUMPTIONS.md)
- [chainjump-solver · docs/OPERATIONS.md](https://github.com/chainjump/chainjump-solver/blob/49542033274110bbb7086557ef820d3cf86b9741/docs/OPERATIONS.md)

---
title: "Install and run a solver"
description: "Prepare dedicated accounts, pinned binaries, private RPC access, and durable state for the continuous solver."
sidebar:
  order: 1
---

The solver continuously discovers intents, prepares payments, bids, proves, and settles. Running it can spend **ETH, XMR, and PROVE**. Complete the configuration and infrastructure checks before starting `run`.

## Deployment model

Use one owner, one host, and one active process for a dedicated Ethereum signer, Monero wallet account **0**, SP1 requester, and state directory. No other program should spend from those identities. The supported design is not an active-active cluster and has no distributed lease that makes shared-state concurrency safe.

Stop the runner before using manual CLI commands, including state diagnostics, or changing configuration. Keep the same identities, deployment, guest, and state paths while obligations are active. Preserve durable state across restarts; deleting it is not a recovery procedure.

## Build the pinned workspace

The Rust toolchain is pinned to **1.97.1**. The solver depends on a sibling checkout of `chainjump`. Repository access may be required because the sources are private.

```sh
git clone git@github.com:chainjump/chainjump.git
git clone git@github.com:chainjump/chainjump-solver.git
cd chainjump
git checkout f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f
cd ../chainjump-solver
git checkout f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e
cargo build --release --locked -p chainjump-solver-sp1 --bins
```

The root crate is SP1-independent. The `chainjump-solver-sp1` adapter builds the `chainjump-solver` and `chainjump-prover` executables and owns the SP1 SDK integration. It embeds the reviewed program-key artifact; startup does not invent a new guest identity.

## Provision the dependencies

- A dedicated mainnet Ethereum EOA that can receive ETH and pay bid/settlement gas. The solver rejects a signer with deployed code.
- A synchronized trusted Monero mainnet daemon, at least two distinct fallback propagation hosts, and an authenticated loopback `monero-wallet-rpc` using the dedicated wallet. Configure the wallet's daemon deliberately; the solver cannot inspect which daemon it actually uses.
- Ethereum read and private submission services meeting the [RPC requirements](/solvers/setup/rpc-requirements/), including inclusion of otherwise valid reverting transactions.
- A separate funded Succinct mainnet requester and an explicitly reviewed nonempty prover whitelist.
- Local durable storage supporting atomic replacement and file/directory `fsync`, with enough capacity for state, artifacts, and logs.

The wallet needs sufficiently many mature spendable outputs for independent reservations, not merely a high aggregate balance. See [payments and inventory](/solvers/operations/payments-and-inventory/).

## Configure and start

```sh
umask 077
mkdir -p state
cp config/example.toml config/solver.toml
```

Edit the copy before running anything: replace placeholder deployment fields and endpoints, provision separate secret files, and review all pricing, timing, gas, inventory, and proof-spend caps. Use the [deployment reference](/reference/deployment/) for the current address, runtime hash, and deployment block.

Secret files must be regular owner-only files, such as mode `0600`, not symlinks. Keep the state directory private, such as mode `0700`. Never put keys, wallet passwords, or private endpoint URLs in public documentation or a Git commit.

```sh
./target/release/chainjump-solver --config config/solver.toml check-config
./target/release/chainjump-prover --config config/solver.toml account
./target/release/chainjump-solver --config config/solver.toml run
```

`check-config` validates configuration without network access; it does not certify provider behavior or available balances. The requester `account` command is a network diagnostic. `run` begins automated economic activity after its checks pass. Do not set `SP1_CIRCUIT_MODE=dev`; the release path rejects it.

Pin the service's working directory because relative paths resolve from the process directory. Use your service manager to supervise the single runner, protect logs, and monitor it. Do not enable the deployment-test bid-hold flag in ordinary operation.

## Sources

- [chainjump-solver · README.md](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/README.md)
- [chainjump-solver · Cargo.toml](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/Cargo.toml)
- [chainjump-solver · rust-toolchain.toml](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/rust-toolchain.toml)
- [chainjump-solver · crates/sp1/src/main.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/crates/sp1/src/main.rs)
- [chainjump-solver · crates/sp1/src/bin/prover.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/crates/sp1/src/bin/prover.rs)
- [chainjump-solver · docs/ASSUMPTIONS.md](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/docs/ASSUMPTIONS.md)

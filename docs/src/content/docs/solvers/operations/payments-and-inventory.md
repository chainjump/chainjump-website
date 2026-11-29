---
title: "Payments and inventory"
description: "Reserve a real unrelayed transaction before bidding, relay only after award, and maintain spendable wallet outputs."
sidebar:
  order: 2
---

The solver reserves a real Monero payment **before signing its Ethereum bid**, so concurrent bids cannot reuse the same wallet inputs.

## Prepare before bidding

Wallet RPC constructs a transfer with `do_not_relay`. The solver cross-checks the raw transaction, relay metadata, keys, outgoing proof, fee, recipient, and selected output. It records input key images durably, freezes them, and verifies the reservation.

One output must cover the full quote. Each swap needs a distinct payment transaction ID and selected output. Startup discards/reprices uncommitted preparations; a durably signed bid retains its exact payment identity.

## Relay after the award

First relay requires a confirmed post-auction award, unchanged winner/terms, and the configured remaining payment time—**600 seconds** in the example. The solver checks the award, remaining time and SP1 verifier route immediately before `relay_tx`. The wallet uses its configured daemon.

An ambiguous response may mean the payment escaped. Recover the same transaction. Once relay is possible, the first-payment cutoff no longer permits abandonment; the settlement deadline governs recovery.

## Propagation and witness readiness

If the payment remains unconfirmed after the trusted pre-relay tip advances by **two blocks**, the solver restores the stored transaction to the trusted daemon if absent and propagates it through fallback daemons. It checks the verifier route and settlement deadline again before each outbound rebroadcast.

One-block inclusion and wallet/daemon consistency establish payment confirmation. The solver then collects inclusion data and an existing qualifying work block within 64 links. It does no mining.

## Inventory

Maintain independent mature spendable outputs plus fee headroom. Frozen inputs and immature change cannot fund new candidates. Ordinary output maturity is **ten blocks**, approximately 20 minutes at the target interval.

Maintenance splits one suitable free mature output into **16 self outputs** using `sweep_single`. The example target is **100 confirmed unspent outputs**, range 1–120; a split adds 15 and can overshoot by 14. Locked confirmed outputs count toward the target. Maintenance may finish after inclusion plus one successor while outputs still mature.

Only one unresolved split is allowed, and payment obligations take priority. Keep reservations for possibly relayed payments even after Ethereum settlement or expiry; follow [recovery](/solvers/operations/recovery/).

## Sources

- [chainjump-solver · src/monero.rs](https://github.com/chainjump/chainjump-solver/blob/2afa3d70efc062eda276a4b0d49ade611a851c23/src/monero.rs)
- [chainjump-solver · src/workflow.rs](https://github.com/chainjump/chainjump-solver/blob/2afa3d70efc062eda276a4b0d49ade611a851c23/src/workflow.rs)
- [chainjump-solver · src/rebalance.rs](https://github.com/chainjump/chainjump-solver/blob/2afa3d70efc062eda276a4b0d49ade611a851c23/src/rebalance.rs)
- [chainjump-solver · src/state.rs](https://github.com/chainjump/chainjump-solver/blob/2afa3d70efc062eda276a4b0d49ade611a851c23/src/state.rs)
- [chainjump-solver · docs/OPERATIONS.md](https://github.com/chainjump/chainjump-solver/blob/2afa3d70efc062eda276a4b0d49ade611a851c23/docs/OPERATIONS.md)

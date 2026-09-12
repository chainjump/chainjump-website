---
title: "Payments and inventory"
description: "Reserve a real unrelayed transaction before bidding, relay only after award, and maintain spendable wallet outputs."
sidebar:
  order: 2
---

The solver commits to an actual reserved Monero payment before it commits an Ethereum bid. This ordering prevents several concurrent bids from independently assuming they can spend the same wallet outputs.

## Prepare before bidding

Wallet RPC constructs a transfer with `do_not_relay`. The solver cross-checks the raw transaction, relay metadata, transaction keys, outgoing proof, fee, transaction ID, recipient, and selected output. It durably records the selected input key images, freezes them, and verifies the reservation before signing a bid.

The payment must contain one selected output that covers the complete quote. The wallet may combine several inputs; splitting the quote across smaller recipient outputs is not sufficient for the guest. Distinct protocol swaps require distinct payment transaction IDs and selected outputs.

If startup finds an uncommitted preparation, it cleans up the owned reservation, thaws as required, discards that candidate, and reprices. Once a bid has been durably signed, recovery preserves its exact payment and transaction identities.

## Relay after the award

The solver waits for the post-auction winner/terms anchor to reach configured depth, then rechecks the award immediately before the first relay. It requires at least `minimum_seconds_before_payment` remaining, 600 seconds in the example, to begin payment.

Initial submission is `relay_tx` through wallet RPC; the wallet forwards to its configured daemon. The solver cannot prove that daemon matches `daemon_url`, so the operator must configure it consistently.

A successful relay response is not inclusion. An ambiguous response may still mean the payment escaped. The solver checks its trusted daemon and retains the exact signed payment for recovery. Once the transaction may have been relayed, the first-payment cutoff no longer authorizes giving up; the real settlement deadline governs recovery.

## Propagation and witness readiness

The solver records the trusted tip before initial relay. If the payment remains unconfirmed after that tip advances by two blocks, it restores the exact stored transaction to the trusted daemon when absent and propagates it to the configured fallback daemons.

Payment confirmation requires one-block inclusion and wallet/daemon consistency. The solver then obtains miner data, transaction-tree paths, and a qualifying work block, potentially following up to 64 links. Honest operation uses miners' existing work and does not mine blocks.

## Inventory is outputs, not just balance

Frozen reservations and ordinary Monero output maturity can leave a wallet unable to fund a fresh candidate despite a sufficient aggregate balance. Maintain multiple independent mature spendable outputs and leave fee headroom. Change from an earlier payment is not instantly available; ordinary output maturity is ten blocks, about 20 minutes at the target interval, not a guaranteed wall-clock delay.

The implementation's lower-priority maintenance uses `sweep_single` to turn one suitable large free mature output into **16 self outputs** when confirmed unspent output count is below `output_target_count`. One split increases that count by 15. The example target is 100; the accepted range is 1–120, and maintenance can overshoot the target by up to 14.

Confirmed but still locked outputs count toward the target. A confirmed split can leave maintenance after inclusion plus one successor while its new outputs are still maturing. Only one unresolved split is allowed. Payment obligations outrank maintenance, and a maintenance failure alone does not imply a funds-recovery halt.

## Never recreate a possibly relayed payment

A terminal Ethereum event does not prove an ambiguous Monero payment was never sent. Preserve its reservation and follow [terminal payment recovery](/solvers/operations/recovery/). Wallet balance or one node's absence report is not permission to replace it with a second payment.

## Sources

- [chainjump-solver · src/monero.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/monero.rs)
- [chainjump-solver · src/workflow.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/workflow.rs)
- [chainjump-solver · src/rebalance.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/rebalance.rs)
- [chainjump-solver · src/state.rs](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/src/state.rs)
- [chainjump-solver · docs/OPERATIONS.md](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/docs/OPERATIONS.md)

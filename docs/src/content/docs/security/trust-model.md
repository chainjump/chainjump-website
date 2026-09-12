---
title: "Security from Monero work"
description: "Honest reuse of miners’ work, the expected cost of fabricated commitments, and the protocol’s security assumptions."
sidebar:
  order: 1
---

Chainjump's security is based on **Monero-equivalent RandomX proof of work**. Honest solvers use a real payment and work already performed by Monero miners; they do **no new mining**. A solver fabricating payment and block commitments must produce a qualifying RandomX result for the data it supplies.

## Honest and dishonest work

An honest solver sends the awarded XMR, obtains the payment and block data from its trusted Monero daemon, and finds an existing block meeting the intent's threshold. The SP1 guest verifies the relevant payment, commitment links, and full RandomX computation. Witness construction and proof generation still consume computation and can incur proving fees, but the solver does not search for newly mined blocks.

For a fabricated commitment, the attacker must supply a work result below the same configured target. Changing the committed payment changes the hashing input, so unrelated miners' work cannot simply be attached to arbitrary new payment data.

Under the protocol's RandomX hardness assumption, a target of difficulty `D` requires approximately `D` hash trials on average. If the intent sets `D = m × D_network`, the expected search work is equivalent to mining **m Monero blocks** at that reference network difficulty. This is an expected-work comparison: a lucky result can occur earlier, and an unlucky search can take longer.

That computational cost is the intended security barrier to fabricated payments. Choosing a different RandomX key does not lower the numeric target. The security model assumes no practical shortcut that makes meeting that target materially cheaper through key choice or other algorithmic techniques.

## What the guest checks

| Check | Binding |
| --- | --- |
| Recipient and outgoing proof | Supported mainnet address and a proof bound to this swap ID |
| Selected output | Correct derivation, view tag, amount at least the quote, and RingCT commitment |
| Transaction inclusion | Payment and miner transaction paths reach the same committed transaction root |
| Payment height | Miner transaction's encoded height meets the chosen minimum |
| Block links | At most 64 commitment links connect payment to selected work |
| RandomX | Full computation on the work blob and supplied key meets the fixed difficulty |
| Public journal | Exact award fields, derived transaction ID, and selected output key |

The contract checks the fixed program identity, journal, timing, and replay markers before paying the stored winner. See the [proof specification](/proofs/payment/) for the exact formats.

## Scope of the work-based model

The guest implements the listed payment-and-work checks rather than the complete Monero consensus rules. It does not check input ring signatures, range proofs, balance, or key-image state. The RandomX key is supplied in the witness and is not checked against an authenticated epoch seed. The security argument for fabricated data rests on the cost of obtaining qualifying work, not on an additional node-acceptance check in the contract.

The minimum height is bound to the supplied miner transaction; it does not independently establish wall-clock freshness. Ordinary output maturity still applies to honest payments. Users should verify receipt and spendability in their Monero wallets.

## Work sharing and economic exposure

One qualifying work blob can cover several distinct payment transactions. Thresholds are not added together across those swaps, and there is no contract-wide cap binding aggregate ETH value to work difficulty. A security budget must account for the total value that shared work can cover, not assume independent mining effort for every swap.

Successful settlement returns the winning solver's bond. The bond penalizes failure to settle, but is not an additional cost for an attacker whose proof is accepted. See [economics](/protocol/economics/) and [replay protection](/security/replay-protection/).

## Other assumptions and operational limits

SP1 soundness, the deployed verifier route, the fixed guest identity, and the pinned cryptographic implementations remain necessary. Solvers also depend on honest-but-fallible Ethereum reads, a trusted synchronized Monero daemon, a dedicated wallet, private submission services, a proving service, and durable local state.

The solver and website index support a tip-only Ethereum reorganization model; their confirmation policies are not Ethereum consensus finality. Payment propagation, qualifying work observation, proof production, and Ethereum inclusion must fit the immutable settlement deadline.

The contract has no owner, pause, dispute, reversal, or rescue method. Expiry returns the winning bond to the user when a winner fails to settle in time; it cannot undo a successful settlement. The [source and verification notes](/reference/sources/) describe the documentation checks and distinguish them from an independent audit.

## Sources

- [chainjump · SECURITY.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/SECURITY.md)
- [chainjump · SPECIFICATION.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/SPECIFICATION.md)
- [chainjump · crates/protocol/src/lib.rs](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/crates/protocol/src/lib.rs)
- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/contracts/src/EthXmrIntentSwap.sol)
- [chainjump-solver · README.md](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/README.md)

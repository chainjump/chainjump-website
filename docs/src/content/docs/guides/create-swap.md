---
title: "Create a swap"
description: "Create an ETH-to-XMR intent, review its terms, and understand what happens next."
sidebar:
  order: 1
---

Chainjump lets an Ethereum user offer ETH for a Monero payment. Solvers compete by offering more XMR, lock a bond, and submit a proof to collect the ETH. The application currently targets the [v0.5 Ethereum mainnet deployment](/reference/deployment/).

To interact with the contract from the command line, follow [Swap on-chain](/guides/swap-onchain/).

Chainjump's security uses Monero's RandomX proof of work: honest solvers reuse work already performed by miners, while a fabricated payment commitment must meet the configured work target. See the [security model](/security/trust-model/) for the expected-work comparison and its assumptions.

## Before starting

Use an Ethereum wallet with enough mainnet ETH for the principal and transaction fees, and a Monero wallet you control. Supply a **95-character Monero mainnet standard address or subaddress**. Integrated addresses, testnet addresses, and stagenet addresses are unsupported. A fresh receiving subaddress can reduce address reuse; it does not hide the address published in the intent.

The recipient is public on Ethereum. Double-check it in your Monero wallet. An intent cannot be edited or cancelled early after creation, and the contract cannot correct a mistyped recipient.

## Enter and review the terms

1. Open [Chainjump](https://chainjump.org), connect the intended Ethereum account, and select Ethereum mainnet.
2. Enter the ETH principal and Monero recipient. Keep ETH available for gas. **Max** leaves a buffer based on twice the estimated creation gas cost; actual wallet fees can differ.
3. Review the estimated XMR and your minimum acceptable amount. The preview is an estimate; the contract enforces the submitted minimum through bidding. See [quotes and settings](/guides/quotes-and-settings/).
4. Choose a settlement window and difficulty multiplier. The current form defaults to **24 hours**, **1× difficulty**, and **1.5% slippage**. Longer windows leave solvers more time; a higher difficulty raises the work threshold and may reduce solver participation.
5. Open the review. The application refreshes relevant observations and prepares the exact intent terms, including the recipient, minimum amount, height, difficulty, and ETH value. Read the displayed acknowledgement before proceeding.
6. Confirm the creation transaction in your wallet. Check the account, mainnet network, destination contract, and ETH value. The website simulates creation before requesting submission, but a simulation does not guarantee inclusion or success.

## After submission

A transaction hash is not a confirmed intent. Wait for the matching `IntentCreated` event and retain the hash or swap ID. If the wallet rejects the request, no transaction was submitted by that request. If submission or confirmation is uncertain, use the existing transaction's **Check again** flow before creating another intent.

Once creation is included, the contract's **61-second auction** runs from that block's timestamp. A qualifying first bid meets your minimum; later bids must offer strictly more XMR. There is no separate user acceptance transaction and no auction extension. The last highest bidder at the close becomes the winner.

The winner then pays XMR and proves the required statement before the deadline. Check your Monero wallet independently for receipt and spendability. If no solver bids, or the winner misses the settlement deadline, follow [tracking and refunds](/guides/tracking-and-refunds/).

## Sources

- [chainjump-website · src/components/IntentForm.tsx](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/src/components/IntentForm.tsx)
- [chainjump-website · src/lib/monero.ts](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/src/lib/monero.ts)
- [chainjump-website · src/lib/transaction-tracker.ts](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/src/lib/transaction-tracker.ts)
- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/contracts/src/EthXmrIntentSwap.sol)
- [chainjump · SECURITY.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/SECURITY.md)

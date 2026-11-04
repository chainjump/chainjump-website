---
title: "Create a swap"
description: "Create an ETH-to-XMR intent, review its terms, and understand what happens next."
sidebar:
  order: 1
---

Swap native ETH for XMR through [Chainjump](https://chainjump.org). For direct contract interaction, see [Swap on-chain](/guides/swap-onchain/).

## Create the intent

1. Connect your Ethereum wallet on **mainnet**. Keep enough ETH for the swap and gas.
2. Enter the ETH amount and a **95-character Monero mainnet standard address or subaddress** from your wallet. Integrated addresses are unsupported.
3. Review the minimum XMR, settlement window, and difficulty. Defaults are **1.5% slippage, 24 hours, and 1× difficulty**; see [quotes and settings](/guides/quotes-and-settings/).
4. Review the refreshed terms, recipient, contract, and ETH value. Confirm the transaction in your wallet.
5. Wait for confirmation, then follow the swap in **History**. Save its transaction hash or swap ID.

Your recipient is public on Ethereum. The intent cannot be edited or cancelled early, so verify the address before submitting.

## After submission

Solvers have **61 seconds from the creation block** to bid. The highest bidder then pays XMR and submits a proof before the settlement deadline; no further acceptance is needed from you.

Check the payment in your Monero wallet. If there is no bid or the winner misses the deadline, follow [tracking and refunds](/guides/tracking-and-refunds/). If confirmation is uncertain, use **Check again** on the existing transaction before creating another intent.

## Sources

- [chainjump-website · src/components/IntentForm.tsx](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/src/components/IntentForm.tsx)
- [chainjump-website · src/lib/monero.ts](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/src/lib/monero.ts)
- [chainjump-website · src/lib/transaction-tracker.ts](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/src/lib/transaction-tracker.ts)
- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/e8ae36295a0ccc82c122486efdae737fce7be64a/contracts/src/EthXmrIntentSwap.sol)
- [chainjump · SECURITY.md](https://github.com/chainjump/chainjump/blob/e8ae36295a0ccc82c122486efdae737fce7be64a/SECURITY.md)

---
title: "Create a swap"
description: "Create an ETH-to-XMR intent, review its terms, and understand what happens next."
sidebar:
  order: 1
---

Swap native ETH for XMR through [Chainjump](https://chainjump.org). For direct contract interaction, see [Swap on-chain](/guides/swap-onchain/).

**New swaps are paused until the solver service is available.** History and
eligible refunds remain accessible. Once enabled, the website's bounded release
limits each intent to 0.002 XMR of undiscounted market value. The steps below
describe that enabled flow; creating an intent directly does not guarantee a bid.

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

- [chainjump-website · src/components/IntentForm.tsx](https://github.com/chainjump/chainjump-website/blob/5f5bc954b7a21994d2c44b9fd7ab67c0bf161581/src/components/IntentForm.tsx)
- [chainjump-website · src/lib/monero.ts](https://github.com/chainjump/chainjump-website/blob/5f5bc954b7a21994d2c44b9fd7ab67c0bf161581/src/lib/monero.ts)
- [chainjump-website · src/lib/transaction-tracker.ts](https://github.com/chainjump/chainjump-website/blob/5f5bc954b7a21994d2c44b9fd7ab67c0bf161581/src/lib/transaction-tracker.ts)
- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/f15a5a5b7409d968e8c10b6382ae7f2ced364870/contracts/src/EthXmrIntentSwap.sol)
- [chainjump · SECURITY.md](https://github.com/chainjump/chainjump/blob/f15a5a5b7409d968e8c10b6382ae7f2ced364870/SECURITY.md)

- [chainjump-website · src/lib/availability.ts](https://github.com/chainjump/chainjump-website/blob/5f5bc954b7a21994d2c44b9fd7ab67c0bf161581/src/lib/availability.ts)

- [chainjump-website · src/components/TestingNotice.tsx](https://github.com/chainjump/chainjump-website/blob/5f5bc954b7a21994d2c44b9fd7ab67c0bf161581/src/components/TestingNotice.tsx)

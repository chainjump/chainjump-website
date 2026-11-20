---
title: "Create a swap"
description: "Create an ETH-to-XMR intent, review its terms, and understand what happens next."
sidebar:
  order: 1
---

Swap native ETH for XMR through [Chainjump](https://chainjump.org). For direct contract interaction, see [Swap on-chain](/guides/swap-onchain/).

The website is in mainnet testing and uses real ETH and XMR. Select **Continue** on the testing notice to open the form. You can open **History** and request an eligible refund directly from the notice. Each intent is limited to 2 XMR of undiscounted market value. Creating an intent does not guarantee a bid.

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

- [chainjump-website · src/components/IntentForm.tsx](https://github.com/chainjump/chainjump-website/blob/c2357f57f1e6e8f5bfa051fa6149aa6959e0f86f/src/components/IntentForm.tsx)
- [chainjump-website · src/lib/monero.ts](https://github.com/chainjump/chainjump-website/blob/c2357f57f1e6e8f5bfa051fa6149aa6959e0f86f/src/lib/monero.ts)
- [chainjump-website · src/lib/transaction-tracker.ts](https://github.com/chainjump/chainjump-website/blob/c2357f57f1e6e8f5bfa051fa6149aa6959e0f86f/src/lib/transaction-tracker.ts)
- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/fa9ee4cb7c37ffb76eb20be6e1ce6b952c0edc50/contracts/src/EthXmrIntentSwap.sol)
- [chainjump · SECURITY.md](https://github.com/chainjump/chainjump/blob/fa9ee4cb7c37ffb76eb20be6e1ce6b952c0edc50/SECURITY.md)

- [chainjump-website · src/components/TestingNotice.tsx](https://github.com/chainjump/chainjump-website/blob/c2357f57f1e6e8f5bfa051fa6149aa6959e0f86f/src/components/TestingNotice.tsx)

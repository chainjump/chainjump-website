---
title: "Swap on-chain"
description: "The createIntent method, its parameters, and submitting a swap through Etherscan."
sidebar:
  order: 2
---

New swaps are paused while the production solver is unavailable. The [September Ethereum mainnet contract](https://etherscan.io/address/0x06e5bea7e937e3b437a1d3009e338191a60c5285) remains available for history and refunds; directly creating an intent there does not supply a solver. The method below documents the on-chain interface for a matching active deployment.

To create an intent, call `createIntent`. Set the transaction's **ETH value** to the amount you want to swap, with additional ETH in your wallet for gas.

```solidity
function createIntent(
    bytes calldata recipientAddress,
    uint64 minXmrAmount,
    uint64 minPaymentHeight,
    uint128 randomxDifficulty,
    uint32 settlementWindowSeconds
) external payable returns (bytes32 swapId);
```

| Parameter | Value to enter |
| --- | --- |
| `recipientAddress` | Your 95-character Monero mainnet standard address or subaddress, encoded as ASCII text in hex: `0x` followed by 190 hex characters. Do not Base58-decode it. |
| `minXmrAmount` | Minimum XMR you will accept, in integer piconero. **1 XMR = 1,000,000,000,000 piconero**. |
| `minPaymentHeight` | Minimum Monero payment block height. Use the latest mined block's height plus one. |
| `randomxDifficulty` | The full network difficulty integer multiplied by your chosen factor, such as 1×, 2×, or 4×. Enter the resulting integer, not the multiplier alone. |
| `settlementWindowSeconds` | Time allowed after the 61-second auction, in seconds: **3,600–86,400**. The website defaults to **86,400** (24 hours). |

The latest mined block height and current network difficulty are visible on Monero explorers such as [xmrchain.net](https://xmrchain.net/). Use fresh values. The ETH value, minimum XMR amount, payment height, and difficulty must all be positive.

You can submit the signed transaction through Etherscan's [Broadcast Transaction](https://etherscan.io/pushTx) tool. Its [Write Contract](https://info.etherscan.com/how-to-use-read-or-write-contract-features-on-etherscan/) form lets you enter the parameters and confirm through a connected wallet once the contract source is verified; this deployment is currently unverified on Etherscan.

## Sources

- [Contract implementation](https://github.com/chainjump/chainjump/blob/f15a5a5b7409d968e8c10b6382ae7f2ced364870/contracts/src/EthXmrIntentSwap.sol)
- [Mainnet deployment](https://github.com/chainjump/chainjump-website/blob/5f5bc954b7a21994d2c44b9fd7ab67c0bf161581/src/lib/fixtures/v05-mainnet-deployment.json)
- [Monero address format](https://github.com/chainjump/chainjump-website/blob/5f5bc954b7a21994d2c44b9fd7ab67c0bf161581/src/lib/monero.ts)
- [Height and difficulty selection](https://github.com/chainjump/chainjump-website/blob/5f5bc954b7a21994d2c44b9fd7ab67c0bf161581/src/lib/monero-network.ts)

- [chainjump-website · README.md](https://github.com/chainjump/chainjump-website/blob/5f5bc954b7a21994d2c44b9fd7ab67c0bf161581/README.md)

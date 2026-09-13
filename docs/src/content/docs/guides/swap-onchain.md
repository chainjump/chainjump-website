---
title: "Swap on-chain"
description: "Create, track, and expire an ETH-to-XMR intent by calling the Ethereum contract directly."
sidebar:
  order: 2
---

You can swap native ETH for XMR by calling Chainjump's Ethereum contract directly. This guide uses Foundry's `cast` command-line tool to prepare and submit the same `createIntent` call used by the website. For the wallet-based website flow, see [Create a swap](/guides/create-swap/).

## 1. Prepare your wallets and connection

Use an Ethereum mainnet account with enough ETH for the swap principal and gas, a mainnet Ethereum RPC connection, and a **95-character Monero mainnet standard address or subaddress** from your receiving wallet. Integrated addresses and other Monero networks are unsupported. Verify the recipient in your Monero wallet: creation checks its byte length, but does not validate its checksum or whether you control it.

The recipient and intent terms will be public on Ethereum. After creation, the recipient and terms cannot be changed, and there is no early cancellation.

Install [Foundry](https://getfoundry.sh/introduction/installation/) and configure an encrypted keystore account named `chainjump-user` using your normal wallet setup. The commands below use that account and prompt for its password. Keep private keys and seed phrases out of command arguments and shell history.

Replace every `REPLACE_...` value and example RPC URL before proceeding. Use the same Bash session for the commands in this guide.

```bash
SWAP_RPC_URL='https://your-ethereum-rpc.example'
SWAP_CONTRACT='0x06e5bea7e937e3b437a1d3009e338191a60c5285'
SWAP_SENDER=$(cast wallet address --account chainjump-user)

cast chain-id --rpc-url "$SWAP_RPC_URL"
cast code "$SWAP_CONTRACT" --rpc-url "$SWAP_RPC_URL" | cast keccak
```

The chain ID must be **1**. Compare the code hash with the published [deployment reference](/reference/deployment/), which also lists the contract address and immutable settings. Stop if they differ. Check that `SWAP_SENDER` is your intended funding account.

This example calls from that account directly. If you adapt it for a smart wallet or another calling contract, the immediate caller becomes the recorded user and refund recipient. It must be able to receive ETH; there is no alternate refund address.

## 2. Choose the intent terms

`createIntent` takes five arguments, in this exact order. The ETH principal is sent separately as the transaction's `value`.

| Argument | What to supply |
| --- | --- |
| `recipientAddress` (`bytes`) | The 95 address characters encoded as raw ASCII bytes, represented in hex for the call. |
| `minXmrAmount` (`uint64`) | Your minimum acceptable XMR amount in integer piconero. **1 XMR = 1,000,000,000,000 piconero**. |
| `minPaymentHeight` (`uint64`) | A fresh minimum Monero payment block height, selected as described below. |
| `randomxDifficulty` (`uint128`) | An absolute positive difficulty target, selected from fresh Monero network observations. |
| `settlementWindowSeconds` (`uint32`) | Whole seconds after the auction closes. This deployment accepts **3,600–86,400**; the website defaults to **86,400**. |

The principal, minimum XMR, height, and difficulty must all be positive. Use exact base-unit integers for the arguments; do not pass decimal XMR or round large integers through floating-point arithmetic. For example, **0.1 XMR is 100000000000 piconero**. This is a unit conversion, not a suggested price. Choose your minimum using current market conditions and [quotes and settings](/guides/quotes-and-settings/); it is not a guarantee that a solver will bid.

### Obtain fresh height and difficulty

Query synchronized Monero mainnet daemons through [`get_info`](https://docs.getmonero.org/rpc-library/monerod-rpc/#get_info). For each daemon, replace the URL and run:

```bash
MONERO_RPC_URL='https://your-monero-mainnet-rpc.example'
curl --fail --silent --show-error "$MONERO_RPC_URL/get_info" \
  --header 'Content-Type: application/json' --data '{}'
```

To follow the website's selection rules, collect at least three healthy responses. Require `status: "OK"`, `mainnet: true`, `synchronized: true`, and no `untrusted: true`. The reported `height` must exceed 1; a nonzero `target_height` must not exceed `height`. Reject the observations if their heights differ by more than three blocks or the highest difficulty exceeds the lowest by more than 10%. Refresh observations older than 60 seconds before preparing the transaction.

Monero's reported `height` is the next block height. Set **`minPaymentHeight` to the highest reported `height`** across those responses. Set **`randomxDifficulty` to the highest observed difficulty multiplied by 1, 2, or 4**, matching the website's choices. Decode the full hexadecimal `wide_difficulty` value into an exact integer; `cast to-dec` accepts a hexadecimal value prefixed with `0x`. Keep the result within `uint128`.

**Passing `1` as the difficulty does not mean 1× network difficulty.** Pass the full calculated target. The contract checks that these fields are positive; it does not fetch network data or correct weak, stale, or impractical terms. These values remain fixed for the intent. See [payment height and difficulty](/guides/quotes-and-settings/#payment-height-and-difficulty) for how the target affects proof work and solver participation.

### Encode the recipient and set the values

```bash
MONERO_RECIPIENT='REPLACE_WITH_YOUR_95_CHARACTER_MONERO_ADDRESS'
RECIPIENT_HEX=$(cast from-utf8 "$MONERO_RECIPIENT")

PRINCIPAL_ETH='REPLACE_WITH_YOUR_ETH_AMOUNT'
MIN_XMR_PICONERO='REPLACE_WITH_YOUR_MINIMUM_IN_PICONERO'
MIN_PAYMENT_HEIGHT='REPLACE_WITH_THE_FRESH_MINIMUM_HEIGHT'
RANDOMX_DIFFICULTY='REPLACE_WITH_THE_FULL_DIFFICULTY_INTEGER'
SETTLEMENT_SECONDS=86400
CREATE_SIGNATURE='createIntent(bytes,uint64,uint64,uint128,uint32)'
```

For `PRINCIPAL_ETH`, use a decimal ETH amount; the later commands append `ether` so Cast interprets the unit correctly. For the recipient, `cast from-utf8` preserves the address's ASCII characters. **Do not Base58-decode the address**, submit its public keys, or use a `string` parameter in the function signature. A valid 95-character address produces `0x` followed by 190 hex characters. Encoding alone does not validate an address.

## 3. Simulate, review, and submit

Simulate with the same sender, arguments, and ETH value you intend to submit:

```bash
cast call "$SWAP_CONTRACT" "$CREATE_SIGNATURE" \
  "$RECIPIENT_HEX" "$MIN_XMR_PICONERO" "$MIN_PAYMENT_HEIGHT" \
  "$RANDOMX_DIFFICULTY" "$SETTLEMENT_SECONDS" \
  --from "$SWAP_SENDER" --value "${PRINCIPAL_ETH}ether" \
  --rpc-url "$SWAP_RPC_URL"
```

This is a read-only simulation. A revert means you should correct the problem before submitting; [contract errors](/reference/events-and-errors/) explain possible failures. A successful simulation does not reserve a swap ID or guarantee execution. Other transactions can change the contract state before yours is included.

Review the destination, sender, recipient, principal, all five arguments, and available gas funds. **The next command signs and broadcasts a mainnet transaction that locks your ETH principal:**

```bash
cast send "$SWAP_CONTRACT" "$CREATE_SIGNATURE" \
  "$RECIPIENT_HEX" "$MIN_XMR_PICONERO" "$MIN_PAYMENT_HEIGHT" \
  "$RANDOMX_DIFFICULTY" "$SETTLEMENT_SECONDS" \
  --value "${PRINCIPAL_ETH}ether" --account chainjump-user \
  --chain 1 --rpc-url "$SWAP_RPC_URL"
```

Save the transaction hash. There is no token approval or ETH wrapping step. Fund the intent through `createIntent`; sending ETH to the contract without this function call does not create a swap. The **solver** supplies the bidding bond, so do not add it to your intended principal.

## 4. Confirm and track the swap

Fetch the creation receipt:

```bash
CREATE_TX_HASH='REPLACE_WITH_YOUR_CREATION_TRANSACTION_HASH'
cast receipt "$CREATE_TX_HASH" --json --rpc-url "$SWAP_RPC_URL"
```

Require a successful receipt and an `IntentCreated` log emitted by `SWAP_CONTRACT` with your user address and submitted terms. In that log, `topics[0]` identifies the event, **`topics[1]` is the swap ID**, and `topics[2]` contains the user address. Use the [event reference](/reference/events-and-errors/) to identify and decode the correct log; do not assume the first receipt log is the event you need. Neither the transaction hash nor a simulated ID is a substitute for the emitted swap ID.

Read the live swap using that ID:

```bash
SWAP_ID='REPLACE_WITH_THE_SWAP_ID_FROM_INTENTCREATED'
cast call "$SWAP_CONTRACT" \
  'getSwap(bytes32)((address,bytes,uint256,address,uint64,uint64,uint128,uint256,uint256))' \
  "$SWAP_ID" --rpc-url "$SWAP_RPC_URL"
```

The tuple contains, in order: user, recipient bytes, ETH principal in wei, best solver, best XMR amount in piconero, minimum payment height, difficulty, auction end timestamp, and settlement deadline timestamp. Before a bid, the solver is the zero address and the stored best amount is your minimum minus one; that is not a quote.

The auction lasts **61 seconds from the creation block timestamp**. Bids can change until it closes. The highest bidder then has until the stored deadline to pay XMR and submit the settlement proof. You do not need to accept a bid, pay a bond, or generate a proof. Monitor `BestBidChanged`, `SwapSettled`, and `SwapExpired` events, or use the website's [History](/guides/tracking-and-refunds/) with the same account. Check receipt and spendability independently in your Monero wallet.

Once settled or expired, `getSwap` reverts with `SwapNotFound`. Check terminal events to distinguish completion from an incorrect swap ID. If receipt retrieval times out, track the existing transaction hash before attempting another creation.

## 5. Request an eligible refund

Refunds require an `expire` transaction; a deadline passing does not transfer ETH automatically.

| Live swap state | When `expire` is allowed | ETH sent to the original user |
| --- | --- | --- |
| No winning bid | At or after the auction end timestamp | Principal |
| Winning bid, still unsettled | At or after the settlement deadline timestamp | Principal plus the winning solver's bond |

The deployed bond is `floor(principal × 500 / 10000)` in wei. Eligibility uses Ethereum block timestamps. Any account can call `expire`, but the ETH always goes to the stored user, and the caller pays gas.

Simulate expiry first, then submit it only if the simulation succeeds and the swap is still eligible:

```bash
cast call "$SWAP_CONTRACT" 'expire(bytes32)' "$SWAP_ID" \
  --from "$SWAP_SENDER" --rpc-url "$SWAP_RPC_URL"

cast send "$SWAP_CONTRACT" 'expire(bytes32)' "$SWAP_ID" \
  --account chainjump-user --chain 1 --rpc-url "$SWAP_RPC_URL"
```

Send no ETH value with expiry. Confirm a successful receipt with the matching `SwapExpired` event. If another transaction settles or expires the swap first, your call can revert; inspect the events before retrying. Gas costs are not refunded. See [tracking and refunds](/guides/tracking-and-refunds/#refund-amounts-and-timing) for the full timing and payout rules.

## Sources

- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/contracts/src/EthXmrIntentSwap.sol)
- [chainjump-website · src/lib/fixtures/v05-mainnet-deployment.json](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/src/lib/fixtures/v05-mainnet-deployment.json)
- [chainjump-website · src/lib/monero.ts](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/src/lib/monero.ts)
- [chainjump-website · src/lib/monero-network.ts](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/src/lib/monero-network.ts)
- [Foundry · cast send](https://getfoundry.sh/cast/reference/send/), [cast call](https://getfoundry.sh/cast/reference/call/), and [cast from-utf8](https://getfoundry.sh/cast/reference/from-utf8/)
- [Monero · monerod RPC reference](https://docs.getmonero.org/rpc-library/monerod-rpc/#get_info)

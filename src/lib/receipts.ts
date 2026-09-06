import { parseEventLogs, stringToHex, type Address, type Hex, type TransactionReceipt } from "viem";

import { CHAINJUMP_ABI, CONTRACT_ADDRESS } from "./contract";

export interface IntentTerms {
  account: Address;
  recipientAddress: string;
  ethPrincipal: bigint;
  minimumXmrAmount: bigint;
  minimumPaymentHeight: bigint;
  randomxDifficulty: bigint;
  settlementWindowSeconds: number;
}

export function requireIntentCreated(receipt: TransactionReceipt, expected: IntentTerms): Hex {
  if (receipt.status !== "success") throw new Error("The intent transaction reverted.");

  const events = parseEventLogs({
    abi: CHAINJUMP_ABI,
    eventName: "IntentCreated",
    logs: receipt.logs.filter((log) => log.address.toLowerCase() === CONTRACT_ADDRESS.toLowerCase()),
    strict: true,
  });
  const creation = events.find(({ args }) =>
    args.user.toLowerCase() === expected.account.toLowerCase() &&
    args.recipientAddress.toLowerCase() === stringToHex(expected.recipientAddress).toLowerCase() &&
    args.ethPrincipal === expected.ethPrincipal &&
    args.minXmrAmount === expected.minimumXmrAmount &&
    args.minPaymentHeight === expected.minimumPaymentHeight &&
    args.randomxDifficulty === expected.randomxDifficulty &&
    args.deadlineTimestamp - args.auctionEndTimestamp === BigInt(expected.settlementWindowSeconds),
  );
  if (!creation) {
    throw new Error(
      "The confirmed transaction did not create the reviewed intent. It may have been cancelled or replaced. Check your history before creating another intent.",
    );
  }
  return creation.args.swapId;
}

export function requireSwapExpired(receipt: TransactionReceipt, swapId: Hex): void {
  if (receipt.status !== "success") throw new Error("The refund transaction reverted.");

  const events = parseEventLogs({
    abi: CHAINJUMP_ABI,
    eventName: "SwapExpired",
    logs: receipt.logs.filter((log) => log.address.toLowerCase() === CONTRACT_ADDRESS.toLowerCase()),
    strict: true,
  });
  if (!events.some(({ args }) => args.swapId.toLowerCase() === swapId.toLowerCase())) {
    throw new Error("The confirmed transaction did not refund this intent. It may have been cancelled or replaced.");
  }
}

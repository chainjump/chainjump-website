import { describe, expect, it } from "vitest";
import { encodeAbiParameters, encodeEventTopics, parseAbiParameters, stringToHex, toHex, type TransactionReceipt } from "viem";
import { CHAINJUMP_ABI, CONTRACT_ADDRESS } from "./contract";
import { requireIntentCreated, requireSwapExpired, type IntentTerms } from "./receipts";

const ID = toHex(1n, { size: 32 });
const ACCOUNT = "0x1111111111111111111111111111111111111111";
const terms: IntentTerms = { account: ACCOUNT, recipientAddress: "4".repeat(95), ethPrincipal: 1n,
  minimumXmrAmount: 2n, minimumPaymentHeight: 3n, randomxDifficulty: 4n, settlementWindowSeconds: 3600 };
const refundLog = { address: CONTRACT_ADDRESS, data: "0x", topics: encodeEventTopics({ abi: CHAINJUMP_ABI, eventName: "SwapExpired", args: { swapId: ID } }) };
const intentLog = { address: CONTRACT_ADDRESS, topics: encodeEventTopics({ abi: CHAINJUMP_ABI, eventName: "IntentCreated", args: { swapId: ID, user: ACCOUNT } }),
  data: encodeAbiParameters(parseAbiParameters("bytes, uint256, uint64, uint64, uint128, uint256, uint256"),
    [stringToHex(terms.recipientAddress), 1n, 2n, 3n, 4n, 100n, 3700n]) };
const receipt = (logs: unknown[], status = "success") => ({ status, logs }) as TransactionReceipt;

describe("confirmed receipt intent and refund validation", () => {
  it("requires the matching contract refund event", () => {
    expect(() => requireSwapExpired(receipt([refundLog]), ID)).not.toThrow();
    expect(() => requireSwapExpired(receipt([]), ID)).toThrow("cancelled or replaced");
    expect(() => requireSwapExpired(receipt([{ ...refundLog, address: ACCOUNT }]), ID)).toThrow();
    expect(() => requireSwapExpired(receipt([refundLog]), toHex(2n, { size: 32 }))).toThrow();
    expect(() => requireSwapExpired(receipt([refundLog], "reverted"), ID)).toThrow("reverted");
  });
  it("accepts only the exact reviewed intent terms, including after replacement", () => {
    expect(requireIntentCreated(receipt([intentLog]), terms)).toBe(ID);
    expect(() => requireIntentCreated(receipt([]), terms)).toThrow("cancelled or replaced");
    expect(() => requireIntentCreated(receipt([intentLog]), { ...terms, ethPrincipal: 2n })).toThrow();
    expect(() => requireIntentCreated(receipt([intentLog]), { ...terms, settlementWindowSeconds: 7200 })).toThrow();
    expect(() => requireIntentCreated(receipt([intentLog], "reverted"), terms)).toThrow("reverted");
  });
});

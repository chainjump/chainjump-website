import type { Address, Hash, Hex } from "viem";
import { CONTRACT_ADDRESS, CONTRACT_DEPLOYMENT_BLOCK, IS_SEPTEMBER_DEPLOYMENT } from "./contract";
import type { IntentTerms } from "./receipts";

export interface PendingTransaction {
  hash: Hash;
  account: Address;
  fromBlock: bigint;
  submittedAt: number;
  nonce?: number;
  action: { kind: "intent"; terms: IntentTerms } | { kind: "refund"; swapId: Hex };
}

export type PendingTransactionSubmission = Omit<PendingTransaction, "submittedAt"> & { submittedAt?: number };

// Keep September's existing browser records intact when opening the new release.
export const PENDING_STORAGE_KEY = IS_SEPTEMBER_DEPLOYMENT ? "chainjump.pending.v1" : `chainjump.pending.v1.${CONTRACT_ADDRESS}`;
const KEY = PENDING_STORAGE_KEY;
const address = (value: unknown): value is Address => typeof value === "string" && /^0x[\da-f]{40}$/i.test(value);
const hash = (value: unknown): value is Hash => typeof value === "string" && /^0x[\da-f]{64}$/i.test(value);
const uint = (value: unknown) => {
  if (typeof value !== "string" || !/^(0|[1-9]\d{0,77})$/.test(value) || BigInt(value) >= 1n << 256n) throw new Error("Invalid pending quantity.");
  return BigInt(value);
};
function storage(): Storage | undefined { try { return globalThis.localStorage; } catch { return undefined; } }

export function loadPendingTransactions(target = storage()): PendingTransaction[] {
  try {
    const text = target?.getItem(KEY);
    if (!text || text.length > 128_000) return [];
    const data = JSON.parse(text);
    if (data.version !== 1 || data.chainId !== 1 || data.contract !== CONTRACT_ADDRESS || !Array.isArray(data.transactions) || data.transactions.length > 50) return [];
    const records: PendingTransaction[] = [];
    for (const item of data.transactions) {
      try {
        if (!hash(item.hash) || !address(item.account) || !item.action ||
            (item.nonce !== undefined && (!Number.isSafeInteger(item.nonce) || item.nonce < 0))) continue;
        const fromBlock = uint(item.fromBlock);
        if (fromBlock < CONTRACT_DEPLOYMENT_BLOCK || fromBlock > BigInt(Number.MAX_SAFE_INTEGER)) continue;
        // Older records have no timestamp: check once on restore, then use the
        // slow interval rather than restarting a fast polling phase on each reload.
        const now = Date.now();
        const submittedAt = Number.isSafeInteger(item.submittedAt) && item.submittedAt >= 0
          ? Math.min(item.submittedAt, now) : Math.max(0, now - 3_600_000);
        let action: PendingTransaction["action"];
        if (item.action.kind === "refund" && hash(item.action.swapId)) action = { kind: "refund", swapId: item.action.swapId };
        else if (item.action.kind === "intent") {
          const t = item.action.terms;
          if (!t || !address(t.account) || t.account.toLowerCase() !== item.account.toLowerCase() ||
              typeof t.recipientAddress !== "string" || t.recipientAddress.length !== 95 ||
              !Number.isInteger(t.settlementWindowSeconds) || t.settlementWindowSeconds < 3600 || t.settlementWindowSeconds > 86400) continue;
          action = { kind: "intent", terms: { account: t.account, recipientAddress: t.recipientAddress,
            ethPrincipal: uint(t.ethPrincipal), minimumXmrAmount: uint(t.minimumXmrAmount), minimumPaymentHeight: uint(t.minimumPaymentHeight),
            randomxDifficulty: uint(t.randomxDifficulty), settlementWindowSeconds: t.settlementWindowSeconds } };
        } else continue;
        if (!records.some((record) => record.hash.toLowerCase() === item.hash.toLowerCase())) {
          records.push({ hash: item.hash, account: item.account, fromBlock, submittedAt, nonce: item.nonce, action });
        }
      } catch { /* Ignore corrupt records without signing or guessing metadata. */ }
    }
    return records;
  } catch { return []; }
}

function write(records: PendingTransaction[], target = storage()): boolean {
  try {
    if (!target) return false;
    target.setItem(KEY, JSON.stringify({ version: 1, chainId: 1, contract: CONTRACT_ADDRESS, transactions: records },
      (_, value) => typeof value === "bigint" ? value.toString() : value));
    return true;
  } catch { return false; }
}
export function savePendingTransaction(record: PendingTransaction, target = storage()): boolean {
  const records = loadPendingTransactions(target).filter((item) => item.hash.toLowerCase() !== record.hash.toLowerCase());
  return records.length < 50 && write([...records, record], target);
}
export function removePendingTransaction(hash: Hash, target = storage()): boolean {
  return write(loadPendingTransactions(target).filter((item) => item.hash.toLowerCase() !== hash.toLowerCase()), target);
}

import { describe, expect, it, vi } from "vitest";
import { toHex } from "viem";
import { CONTRACT_DEPLOYMENT_BLOCK } from "./contract";
import { loadPendingTransactions, removePendingTransaction, savePendingTransaction, type PendingTransaction } from "./pending-transactions";

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return { get length() { return values.size; }, clear: () => values.clear(), key: (i) => [...values.keys()][i] ?? null,
    getItem: (key) => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value); }, removeItem: (key) => { values.delete(key); } };
}
const refund: PendingTransaction = { hash: toHex(1n, { size: 32 }), account: "0x1111111111111111111111111111111111111111",
  fromBlock: CONTRACT_DEPLOYMENT_BLOCK + 1n, submittedAt: Date.UTC(2026, 8, 15), nonce: 7, action: { kind: "refund", swapId: toHex(2n, { size: 32 }) } };
describe("pending transaction persistence", () => {
  it("does not overwrite September records when the current deployment changes", () => {
    const storage = memoryStorage();
    const september = JSON.stringify({ version: 1, chainId: 1, contract: "0x06e5bea7e937e3b437a1d3009e338191a60c5285", transactions: [] });
    storage.setItem("chainjump.pending.v1", september);
    savePendingTransaction(refund, storage);
    expect(loadPendingTransactions(storage)).toEqual([refund]);
    expect(storage.getItem("chainjump.pending.v1")).toBe(september);
    removePendingTransaction(refund.hash, storage);
    expect(storage.getItem("chainjump.pending.v1")).toBe(september);
  });
  it("preserves submission age and upgrades older records without losing pending transactions", () => {
    const storage = memoryStorage();
    savePendingTransaction(refund, storage);
    const restored = loadPendingTransactions(storage)[0]!;
    savePendingTransaction({ ...restored, nonce: 8 }, storage);
    expect(loadPendingTransactions(storage)[0]?.submittedAt).toBe(refund.submittedAt);
    const key = storage.key(0)!;
    const payload = JSON.parse(storage.getItem(key)!);
    delete payload.transactions[0].submittedAt;
    storage.setItem(key, JSON.stringify(payload));
    const now = Date.UTC(2026, 8, 15, 12);
    const clock = vi.spyOn(Date, "now").mockReturnValue(now);
    try {
      const legacy = loadPendingTransactions(storage)[0]!;
      expect(legacy.hash).toBe(refund.hash);
      expect(legacy.submittedAt).toBe(now - 3_600_000);
      savePendingTransaction(legacy, storage);
      clock.mockReturnValue(now + 3_600_000);
      expect(loadPendingTransactions(storage)[0]?.submittedAt).toBe(legacy.submittedAt);
    } finally { clock.mockRestore(); }
  });
  it("restores refund hashes, original nonces, sender and scan bounds after reload", () => {
    const storage = memoryStorage();
    expect(savePendingTransaction(refund, storage)).toBe(true);
    expect(loadPendingTransactions(storage)).toEqual([refund]);
    savePendingTransaction({ ...refund, nonce: 8 }, storage);
    expect(loadPendingTransactions(storage)).toEqual([{ ...refund, nonce: 8 }]);
    removePendingTransaction(refund.hash, storage);
    expect(loadPendingTransactions(storage)).toEqual([]);
  });
  it("restores reviewed intent terms without precision loss", () => {
    const storage = memoryStorage();
    const intent: PendingTransaction = { ...refund, action: { kind: "intent", terms: { account: refund.account,
      recipientAddress: "4".repeat(95), ethPrincipal: 1_000_000_000_000_000_001n, minimumXmrAmount: 1n,
      minimumPaymentHeight: 1n, randomxDifficulty: 1n << 100n, settlementWindowSeconds: 86400 } } };
    savePendingTransaction(intent, storage);
    expect(loadPendingTransactions(storage)).toEqual([intent]);
  });
  it("ignores corrupt records and other deployments without signing anything", () => {
    const storage = memoryStorage(); savePendingTransaction(refund, storage);
    const key = storage.key(0)!;
    const payload = JSON.parse(storage.getItem(key)!); payload.contract = "0x2222222222222222222222222222222222222222";
    storage.setItem(key, JSON.stringify(payload));
    expect(loadPendingTransactions(storage)).toEqual([]);
    storage.setItem(key, "not json"); expect(loadPendingTransactions(storage)).toEqual([]);
  });
  it("reports unavailable storage instead of stopping confirmation tracking", () => {
    const storage = memoryStorage(); storage.setItem = () => { throw new Error("denied"); };
    expect(savePendingTransaction(refund, storage)).toBe(false);
  });
});

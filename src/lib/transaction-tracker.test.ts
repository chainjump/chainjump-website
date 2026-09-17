import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toHex, TransactionNotFoundError, TransactionReceiptNotFoundError, type Hash, type TransactionReceipt } from "viem";

import { trackTransaction, type TransactionTracker } from "./transaction-tracker";
import { RpcRateLimitError } from "./rpc-rate-limit";

const rpc = vi.hoisted(() => ({
  getTransaction: vi.fn(),
  getTransactionReceipt: vi.fn(),
  getBlockNumber: vi.fn(),
  getTransactionCount: vi.fn(),
  getBlock: vi.fn(),
}));
vi.mock("./ethereum", () => ({ publicClient: rpc }));

const ACCOUNT = "0x1111111111111111111111111111111111111111";
const ORIGINAL_HASH = toHex(1n, { size: 32 });
const REPLACEMENT_HASH = toHex(2n, { size: 32 });
const NONCE = 7;
let trackers: TransactionTracker[];
let head: bigint;
let minedAt: bigint | null;

function confirmedReceipt(hash: Hash, blockNumber: bigint): TransactionReceipt {
  return {
    transactionHash: hash,
    blockHash: toHex(blockNumber, { size: 32 }),
    blockNumber,
    from: ACCOUNT,
    to: ACCOUNT,
    contractAddress: null,
    cumulativeGasUsed: 21_000n,
    effectiveGasPrice: 1n,
    gasUsed: 21_000n,
    logs: [],
    logsBloom: "0x",
    status: "success",
    transactionIndex: 0,
    type: "eip1559",
  };
}

function startTracker() {
  const tracker = trackTransaction({ hash: ORIGINAL_HASH, account: ACCOUNT, fromBlock: 100n });
  trackers.push(tracker);
  return tracker;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  trackers = [];
  head = 100n;
  minedAt = null;
  rpc.getTransaction.mockResolvedValue({ hash: ORIGINAL_HASH, from: ACCOUNT, nonce: NONCE });
  rpc.getTransactionReceipt.mockImplementation(async ({ hash }: { hash: Hash }) => {
    if (hash === REPLACEMENT_HASH && minedAt !== null) return confirmedReceipt(hash, minedAt);
    throw new TransactionReceiptNotFoundError({ hash });
  });
  rpc.getBlockNumber.mockImplementation(async () => head);
  rpc.getTransactionCount.mockImplementation(async ({ blockNumber }: { blockNumber: bigint }) => (
    minedAt !== null && blockNumber >= minedAt ? NONCE + 1 : NONCE
  ));
  rpc.getBlock.mockImplementation(async ({ blockNumber }: { blockNumber: bigint }) => ({
    hash: toHex(blockNumber, { size: 32 }),
    transactions: blockNumber === minedAt
      ? [{ from: ACCOUNT, nonce: NONCE, hash: REPLACEMENT_HASH }]
      : [],
  }));
});

afterEach(() => {
  for (const tracker of trackers) tracker.stop();
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe("page-lifetime transaction tracking", () => {
  it("slows after five minutes and one hour without resetting age on manual checks", async () => {
    const tracker = startTracker();
    await vi.advanceTimersByTimeAsync(300_000);
    const fastReads = rpc.getTransactionReceipt.mock.calls.length;
    await vi.advanceTimersByTimeAsync(14_999);
    expect(rpc.getTransactionReceipt).toHaveBeenCalledTimes(fastReads);
    await vi.advanceTimersByTimeAsync(1);
    expect(rpc.getTransactionReceipt).toHaveBeenCalledTimes(fastReads + 1);
    await vi.advanceTimersByTimeAsync(3_285_000);
    const slowReads = rpc.getTransactionReceipt.mock.calls.length;
    await vi.advanceTimersByTimeAsync(59_999);
    expect(rpc.getTransactionReceipt).toHaveBeenCalledTimes(slowReads);
    tracker.check(); await vi.advanceTimersByTimeAsync(0);
    expect(rpc.getTransactionReceipt).toHaveBeenCalledTimes(slowReads + 1);
    await vi.advanceTimersByTimeAsync(59_999);
    expect(rpc.getTransactionReceipt).toHaveBeenCalledTimes(slowReads + 1);
    await vi.advanceTimersByTimeAsync(1);
    expect(rpc.getTransactionReceipt).toHaveBeenCalledTimes(slowReads + 2);
  });

  it("checks an old restored transaction immediately then once a minute and still recovers replacement", async () => {
    const tracker = trackTransaction({ hash: ORIGINAL_HASH, account: ACCOUNT, fromBlock: 100n, nonce: NONCE,
      submittedAt: Date.now() - 7_200_000 });
    trackers.push(tracker);
    await vi.advanceTimersByTimeAsync(0);
    expect(rpc.getTransactionReceipt).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(59_999);
    expect(rpc.getTransactionReceipt).toHaveBeenCalledTimes(1);
    head = 140n; minedAt = 112n;
    await vi.advanceTimersByTimeAsync(1);
    await expect(tracker.receipt).resolves.toEqual(confirmedReceipt(REPLACEMENT_HASH, 112n));
    expect(rpc.getTransaction).not.toHaveBeenCalled();
  });

  it("waits for the quota reset even when manually checked and retains the pending transaction", async () => {
    const retryAt = Date.now() + 120_000;
    rpc.getTransaction.mockRejectedValueOnce(new RpcRateLimitError(retryAt));
    const tracker = startTracker();
    const completed = vi.fn(); void tracker.receipt.then(completed);
    await vi.advanceTimersByTimeAsync(0);
    tracker.check();
    await vi.advanceTimersByTimeAsync(119_999);
    expect(rpc.getTransaction).toHaveBeenCalledTimes(1);
    expect(rpc.getTransactionReceipt).not.toHaveBeenCalled();
    expect(completed).not.toHaveBeenCalled();
    rpc.getTransactionReceipt.mockResolvedValue(confirmedReceipt(ORIGINAL_HASH, 101n));
    await vi.advanceTimersByTimeAsync(1);
    await expect(tracker.receipt).resolves.toEqual(confirmedReceipt(ORIGINAL_HASH, 101n));
  });

  it("saves the wallet nonce during a quota pause and recovers a replacement after it resets", async () => {
    const retryAt = Date.now() + 120_000;
    rpc.getTransaction.mockRejectedValue(new RpcRateLimitError(retryAt));
    const onNonce = vi.fn();
    const onRateLimit = vi.fn();
    const readNonce = vi.fn(async () => { await new Promise((resolve) => setTimeout(resolve, 1000)); return NONCE; });
    const tracker = trackTransaction({ hash: ORIGINAL_HASH, account: ACCOUNT, fromBlock: 100n, readNonce, onNonce, onRateLimit });
    trackers.push(tracker);
    await vi.advanceTimersByTimeAsync(0);
    expect(onRateLimit).toHaveBeenCalledWith(retryAt);
    expect(onNonce).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(onNonce).toHaveBeenCalledExactlyOnceWith(NONCE);
    expect(rpc.getTransactionReceipt).not.toHaveBeenCalled();
    rpc.getTransaction.mockRejectedValue(new TransactionNotFoundError({ hash: ORIGINAL_HASH }));
    head = 140n; minedAt = 112n;
    await vi.advanceTimersByTimeAsync(119_000);
    await expect(tracker.receipt).resolves.toEqual(confirmedReceipt(REPLACEMENT_HASH, 112n));
    expect(readNonce).toHaveBeenCalledTimes(1);
    expect(rpc.getTransaction).toHaveBeenCalledTimes(1);
  });

  it("continues receipt tracking if wallet nonce recovery fails, without repeating the fallback", async () => {
    rpc.getTransaction.mockRejectedValue(new RpcRateLimitError(Date.now() + 10_000));
    const readNonce = vi.fn().mockRejectedValue(new Error("Wallet disconnected"));
    const onNonce = vi.fn();
    const tracker = trackTransaction({ hash: ORIGINAL_HASH, account: ACCOUNT, fromBlock: 100n, readNonce, onNonce });
    trackers.push(tracker);
    await vi.advanceTimersByTimeAsync(0);
    rpc.getTransaction.mockRejectedValue(new RpcRateLimitError(Date.now() + 20_000));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(readNonce).toHaveBeenCalledTimes(1);
    expect(onNonce).not.toHaveBeenCalled();
    rpc.getTransactionReceipt.mockResolvedValue(confirmedReceipt(ORIGINAL_HASH, 101n));
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(tracker.receipt).resolves.toEqual(confirmedReceipt(ORIGINAL_HASH, 101n));
  });

  it("ignores a late wallet nonce once the tracker is stopped", async () => {
    rpc.getTransaction.mockRejectedValue(new RpcRateLimitError(Date.now() + 120_000));
    let finish!: (nonce: number) => void;
    const readNonce = vi.fn(() => new Promise<number>((resolve) => { finish = resolve; }));
    const onNonce = vi.fn();
    const tracker = trackTransaction({ hash: ORIGINAL_HASH, account: ACCOUNT, fromBlock: 100n, readNonce, onNonce });
    trackers.push(tracker);
    await vi.advanceTimersByTimeAsync(0);
    tracker.stop(); finish(NONCE);
    await vi.advanceTimersByTimeAsync(0);
    expect(onNonce).not.toHaveBeenCalled();
  });

  it("resumes with a persisted nonce even after the original disappeared", async () => {
    rpc.getTransaction.mockRejectedValue(new Error("unknown original"));
    head = 140n; minedAt = 112n;
    const tracker = trackTransaction({ hash: ORIGINAL_HASH, account: ACCOUNT, fromBlock: 100n, nonce: NONCE });
    trackers.push(tracker);
    await expect(tracker.receipt).resolves.toEqual(confirmedReceipt(REPLACEMENT_HASH, 112n));
    expect(rpc.getTransaction).not.toHaveBeenCalled();
  });

  it("rejects a receipt from an orphaned block and continues monitoring", async () => {
    const receipt = { ...confirmedReceipt(ORIGINAL_HASH, 101n), blockHash: toHex(999n, { size: 32 }) };
    rpc.getTransactionReceipt.mockResolvedValue(receipt);
    const tracker = startTracker(); const completed = vi.fn(); void tracker.receipt.then(completed);
    await vi.advanceTimersByTimeAsync(4000); expect(completed).not.toHaveBeenCalled();
    rpc.getTransactionReceipt.mockResolvedValue(confirmedReceipt(ORIGINAL_HASH, 101n));
    await vi.advanceTimersByTimeAsync(4000); expect(completed).toHaveBeenCalledTimes(1);
  });
  it("recovers an older replacement after the UI timeout and an RPC failure, exactly once", async () => {
    const tracker = startTracker();
    const onConfirmed = vi.fn();
    void tracker.receipt.then(onConfirmed);
    await vi.advanceTimersByTimeAsync(181_000);
    expect(onConfirmed).not.toHaveBeenCalled();

    // The RPC no longer knows the original, but the monitor retained its nonce.
    rpc.getTransaction.mockRejectedValue(new TransactionNotFoundError({ hash: ORIGINAL_HASH }));
    rpc.getTransactionReceipt.mockRejectedValueOnce(new Error("temporary RPC outage"));
    head = 140n;
    minedAt = 112n;
    await vi.advanceTimersByTimeAsync(4_000);
    expect(onConfirmed).not.toHaveBeenCalled();

    tracker.check();
    await vi.advanceTimersByTimeAsync(0);
    await expect(tracker.receipt).resolves.toEqual(confirmedReceipt(REPLACEMENT_HASH, 112n));
    expect(rpc.getBlock).toHaveBeenCalledWith({ blockNumber: 112n, includeTransactions: true });
    expect(rpc.getTransaction).toHaveBeenCalledTimes(1);

    tracker.check();
    await vi.advanceTimersByTimeAsync(8_000);
    expect(onConfirmed).toHaveBeenCalledTimes(1);
  });

  it("backfills missed blocks even when historical account state is unavailable", async () => {
    const tracker = startTracker();
    await vi.advanceTimersByTimeAsync(0);
    head = 140n;
    minedAt = 112n;
    rpc.getTransactionCount.mockImplementation(async ({ blockNumber }: { blockNumber: bigint }) => {
      if (blockNumber !== head) throw new Error("historical state unavailable");
      return NONCE + 1;
    });

    await vi.advanceTimersByTimeAsync(12_000);
    await expect(tracker.receipt).resolves.toEqual(confirmedReceipt(REPLACEMENT_HASH, 112n));
    expect(rpc.getBlock.mock.calls.filter(([args]) => args.blockNumber === 140n)).toHaveLength(1);
  });

  it("accepts an original mined receipt when transaction metadata is unavailable", async () => {
    rpc.getTransaction.mockRejectedValue(new Error("transaction lookup unavailable"));
    rpc.getTransactionReceipt.mockResolvedValue(confirmedReceipt(ORIGINAL_HASH, 101n));
    const tracker = startTracker();

    await expect(tracker.receipt).resolves.toEqual(confirmedReceipt(ORIGINAL_HASH, 101n));
    expect(rpc.getTransactionCount).not.toHaveBeenCalled();
  });

  it("does not guess a replacement when the submitted nonce was never observed", async () => {
    rpc.getTransaction.mockRejectedValue(new TransactionNotFoundError({ hash: ORIGINAL_HASH }));
    minedAt = 101n;
    head = 110n;
    const tracker = startTracker();
    const onConfirmed = vi.fn();
    void tracker.receipt.then(onConfirmed);

    await vi.advanceTimersByTimeAsync(8_000);
    expect(onConfirmed).not.toHaveBeenCalled();
    expect(rpc.getTransactionCount).not.toHaveBeenCalled();
  });

  it("stops polling when its page is unmounted", async () => {
    const tracker = startTracker();
    await vi.advanceTimersByTimeAsync(0);
    const previousReads = rpc.getTransactionReceipt.mock.calls.length;
    tracker.stop();

    await vi.advanceTimersByTimeAsync(8_000);
    expect(rpc.getTransactionReceipt).toHaveBeenCalledTimes(previousReads);
  });
});

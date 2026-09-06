import { beforeEach, describe, expect, it, vi } from "vitest";
import { stringToHex, toHex, type Hash } from "viem";

import { CONTRACT_DEPLOYMENT_BLOCK } from "./contract";
import { deriveSwapStatus, loadSwapHistory, type SwapHistory, type SwapHistorySnapshot } from "./history";

const rpc = vi.hoisted(() => ({ getBlock: vi.fn(), getLogs: vi.fn() }));
vi.mock("./ethereum", () => ({ publicClient: rpc }));

beforeEach(() => vi.resetAllMocks());

const BASE_SWAP: SwapHistory = {
  swapId: `0x${"11".repeat(32)}`,
  user: "0x1111111111111111111111111111111111111111",
  recipientAddress: "4".repeat(95),
  ethPrincipal: 1n,
  minimumXmrAmount: 1n,
  minimumPaymentHeight: 1n,
  randomxDifficulty: 1n,
  auctionEndTimestamp: 100,
  deadlineTimestamp: 200,
  events: [
    {
      kind: "created",
      transactionHash: `0x${"22".repeat(32)}`,
      blockNumber: 1n,
      logIndex: 0,
    },
  ],
};

const CACHED_HEAD = CONTRACT_DEPLOYMENT_BLOCK + 40n;
const NEW_SWAP_ID = toHex(2n, { size: 32 });

function header(blockNumber: bigint) {
  return { number: blockNumber, hash: toHex(blockNumber, { size: 32 }), timestamp: blockNumber * 12n };
}

function mockBlocks(head: bigint, changedHashes = new Map<bigint, Hash>()) {
  rpc.getBlock.mockImplementation(async ({ blockNumber = head }: { blockNumber?: bigint }) => ({
    ...header(blockNumber),
    hash: changedHashes.get(blockNumber) ?? header(blockNumber).hash,
  }));
}

function knownSwap(createdAt = CONTRACT_DEPLOYMENT_BLOCK + 1n, swapId = BASE_SWAP.swapId): SwapHistory {
  return {
    ...BASE_SWAP,
    swapId,
    events: [{
      kind: "created",
      transactionHash: toHex(createdAt, { size: 32 }),
      blockNumber: createdAt,
      logIndex: 0,
      timestamp: 39,
    }],
  };
}

function cachedSnapshot(swaps = [knownSwap()]): SwapHistorySnapshot {
  return {
    user: BASE_SWAP.user,
    swaps,
    blockNumber: CACHED_HEAD,
    blockHash: header(CACHED_HEAD).hash,
    blockTimestamp: Number(header(CACHED_HEAD).timestamp),
    checkpointBlockNumber: CACHED_HEAD - 12n,
    checkpointBlockHash: header(CACHED_HEAD - 12n).hash,
  };
}

interface FixtureLog {
  args: Record<string, unknown>;
  transactionHash: Hash;
  blockNumber: bigint;
  logIndex: number;
}

function creationLog(blockNumber: bigint, swapId = BASE_SWAP.swapId): FixtureLog {
  return {
    args: {
      swapId,
      user: BASE_SWAP.user,
      recipientAddress: stringToHex(BASE_SWAP.recipientAddress),
      ethPrincipal: BASE_SWAP.ethPrincipal,
      minXmrAmount: BASE_SWAP.minimumXmrAmount,
      minPaymentHeight: BASE_SWAP.minimumPaymentHeight,
      randomxDifficulty: BASE_SWAP.randomxDifficulty,
      auctionEndTimestamp: BigInt(BASE_SWAP.auctionEndTimestamp),
      deadlineTimestamp: BigInt(BASE_SWAP.deadlineTimestamp),
    },
    transactionHash: toHex(blockNumber, { size: 32 }),
    blockNumber,
    logIndex: 0,
  };
}

function mockLogs(events: Record<string, FixtureLog[]> = {}) {
  rpc.getLogs.mockImplementation(async (request: {
    event: { name: string };
    fromBlock: bigint;
    toBlock: bigint;
  }) => (events[request.event.name] ?? []).filter(
    (log) => log.blockNumber >= request.fromBlock && log.blockNumber <= request.toBlock,
  ));
}

describe("swap lifecycle derivation", () => {
  it("derives auction and no-bid refund states", () => {
    expect(deriveSwapStatus(BASE_SWAP, 99)).toBe("auction");
    expect(deriveSwapStatus(BASE_SWAP, 100)).toBe("refundable");
  });

  it("derives winning settlement and deadline refund states", () => {
    const bidSwap: SwapHistory = {
      ...BASE_SWAP,
      events: [
        ...BASE_SWAP.events,
        {
          kind: "bid",
          transactionHash: `0x${"33".repeat(32)}`,
          blockNumber: 2n,
          logIndex: 0,
        },
      ],
    };
    expect(deriveSwapStatus(bidSwap, 100)).toBe("settlement");
    expect(deriveSwapStatus(bidSwap, 200)).toBe("refundable");
  });

  it("prioritizes terminal events", () => {
    const settled: SwapHistory = {
      ...BASE_SWAP,
      events: [
        ...BASE_SWAP.events,
        {
          kind: "settled",
          transactionHash: `0x${"44".repeat(32)}`,
          blockNumber: 3n,
          logIndex: 0,
        },
      ],
    };
    expect(deriveSwapStatus(settled, 1_000)).toBe("settled");
  });
});

describe("history snapshot", () => {
  it("pairs creation events with the timestamp of their scan's upper block bound", async () => {
    const blockNumber = CONTRACT_DEPLOYMENT_BLOCK + 5n;
    rpc.getBlock.mockImplementation(async ({ blockNumber: requested = blockNumber }: { blockNumber?: bigint }) => ({
      ...header(requested),
      timestamp: requested === blockNumber ? 99n : header(requested).timestamp,
    }));
    mockLogs({ IntentCreated: [creationLog(CONTRACT_DEPLOYMENT_BLOCK)] });

    const snapshot = await loadSwapHistory(BASE_SWAP.user);

    expect(snapshot.blockNumber).toBe(blockNumber);
    expect(snapshot.blockTimestamp).toBe(99);
    expect(snapshot.swaps).toHaveLength(1);
    expect(rpc.getBlock.mock.calls.filter(([request]) => request.blockTag === "latest")).toHaveLength(1);
    for (const [request] of rpc.getLogs.mock.calls) expect(request.toBlock).toBe(blockNumber);
    expect(deriveSwapStatus(snapshot.swaps[0]!, snapshot.blockTimestamp)).toBe("auction");
  });

  it("returns the observation block even when the wallet has no intents", async () => {
    mockBlocks(CONTRACT_DEPLOYMENT_BLOCK);
    mockLogs();

    await expect(loadSwapHistory(BASE_SWAP.user)).resolves.toMatchObject({
      user: BASE_SWAP.user,
      swaps: [],
      blockNumber: CONTRACT_DEPLOYMENT_BLOCK,
      blockHash: header(CONTRACT_DEPLOYMENT_BLOCK).hash,
    });
  });
});

describe("incremental history", () => {
  it("discovers new intents and deduplicates replayed lifecycle events within the overlap", async () => {
    const previous = cachedSnapshot();
    const bidBlock = CACHED_HEAD - 2n;
    previous.swaps[0]!.events.push({
      kind: "bid",
      blockNumber: bidBlock,
      transactionHash: toHex(bidBlock, { size: 32 }),
      logIndex: 1,
      timestamp: 1,
      xmrAmount: 2n,
    });
    const before = structuredClone(previous);
    const bid: FixtureLog = {
      args: { swapId: BASE_SWAP.swapId, bestSolver: BASE_SWAP.user, bidXmrAmount: 3n },
      blockNumber: bidBlock,
      transactionHash: toHex(bidBlock, { size: 32 }),
      logIndex: 1,
    };
    mockBlocks(CACHED_HEAD + 1n);
    mockLogs({
      IntentCreated: [creationLog(CACHED_HEAD + 1n, NEW_SWAP_ID)],
      BestBidChanged: [bid, bid],
    });

    const snapshot = await loadSwapHistory(BASE_SWAP.user, previous);

    expect(snapshot.swaps).toHaveLength(2);
    expect(snapshot.swaps.some(({ swapId }) => swapId === NEW_SWAP_ID)).toBe(true);
    const bids = snapshot.swaps.find(({ swapId }) => swapId === BASE_SWAP.swapId)!.events
      .filter(({ kind }) => kind === "bid");
    expect(bids).toHaveLength(1);
    expect(bids[0]?.xmrAmount).toBe(3n);
    expect(bids[0]?.timestamp).toBe(Number(header(bidBlock).timestamp));
    for (const [request] of rpc.getLogs.mock.calls) {
      expect(request.fromBlock).toBe(CACHED_HEAD - 11n);
      expect(request.toBlock).toBe(CACHED_HEAD + 1n);
    }
    expect(previous).toEqual(before);

    mockBlocks(CACHED_HEAD + 2n);
    const next = await loadSwapHistory(BASE_SWAP.user, snapshot);
    expect(next.swaps).toHaveLength(2);
    expect(next.swaps.find(({ swapId }) => swapId === BASE_SWAP.swapId)!.events).toHaveLength(2);
  });

  it("does no log scan when the block number and hash are unchanged", async () => {
    const previous = cachedSnapshot();
    mockBlocks(CACHED_HEAD);

    await expect(loadSwapHistory(BASE_SWAP.user, previous)).resolves.toBe(previous);
    expect(rpc.getLogs).not.toHaveBeenCalled();
    expect(rpc.getBlock).toHaveBeenCalledTimes(1);
  });

  it.each(["bid", "settled", "expired"] as const)("removes orphaned creations and %s events on a shallow reorg", async (kind) => {
    const previous = cachedSnapshot([knownSwap(), knownSwap(CACHED_HEAD - 1n, NEW_SWAP_ID)]);
    previous.swaps[0]!.events.push({
      kind,
      blockNumber: CACHED_HEAD,
      transactionHash: toHex(50n, { size: 32 }),
      logIndex: 1,
      timestamp: 500,
    });
    mockBlocks(CACHED_HEAD, new Map([[CACHED_HEAD, toHex(999n, { size: 32 })]]));
    mockLogs();

    const snapshot = await loadSwapHistory(BASE_SWAP.user, previous);

    expect(snapshot.swaps).toHaveLength(1);
    expect(snapshot.swaps[0]?.swapId).toBe(BASE_SWAP.swapId);
    expect(snapshot.swaps[0]?.events.map((event) => event.kind)).toEqual(["created"]);
    expect(previous.swaps[0]?.events).toHaveLength(2);
    expect(rpc.getLogs.mock.calls[0]?.[0].fromBlock).toBe(CACHED_HEAD - 11n);
  });

  it("reloads from deployment when the reorg changes the retained checkpoint", async () => {
    const previous = cachedSnapshot();
    mockBlocks(CACHED_HEAD + 1n, new Map([
      [previous.checkpointBlockNumber, toHex(999n, { size: 32 })],
    ]));
    mockLogs();

    const snapshot = await loadSwapHistory(BASE_SWAP.user, previous);

    expect(snapshot.swaps).toEqual([]);
    expect(rpc.getLogs.mock.calls[0]?.[0].fromBlock).toBe(CONTRACT_DEPLOYMENT_BLOCK);
  });

  it("rewinds recent history when the reported head moves backwards", async () => {
    const previous = cachedSnapshot([knownSwap(), knownSwap(CACHED_HEAD, NEW_SWAP_ID)]);
    mockBlocks(CACHED_HEAD - 2n);
    mockLogs();

    const snapshot = await loadSwapHistory(BASE_SWAP.user, previous);

    expect(snapshot.blockNumber).toBe(CACHED_HEAD - 2n);
    expect(snapshot.swaps.map(({ swapId }) => swapId)).toEqual([BASE_SWAP.swapId]);
    expect(rpc.getLogs.mock.calls[0]?.[0].fromBlock).toBe(CACHED_HEAD - 11n);
  });

  it("preserves the previous cursor and events if any lifecycle query fails", async () => {
    const previous = cachedSnapshot();
    const before = structuredClone(previous);
    mockBlocks(CACHED_HEAD + 1n);
    mockLogs({ IntentCreated: [creationLog(CACHED_HEAD + 1n, NEW_SWAP_ID)] });
    const successfulQuery = rpc.getLogs.getMockImplementation()!;
    rpc.getLogs.mockImplementation(async (request) => {
      if (request.event.name === "BestBidChanged") throw new Error("RPC unavailable");
      return successfulQuery(request);
    });

    await expect(loadSwapHistory(BASE_SWAP.user, previous)).rejects.toThrow("RPC unavailable");
    expect(previous).toEqual(before);
  });

  it("rejects a scan if its upper block changes before completion", async () => {
    const previous = cachedSnapshot();
    const before = structuredClone(previous);
    mockBlocks(CACHED_HEAD + 1n, new Map([[CACHED_HEAD + 1n, toHex(999n, { size: 32 })]]));
    rpc.getBlock.mockResolvedValueOnce(header(CACHED_HEAD + 1n));
    mockLogs();

    await expect(loadSwapHistory(BASE_SWAP.user, previous)).rejects.toThrow("reorganized during");
    expect(previous).toEqual(before);
  });

  it("retains older terminal swaps without re-querying their lifecycle or timestamps", async () => {
    const previous = cachedSnapshot();
    const settledBlock = CACHED_HEAD - 20n;
    previous.swaps[0]!.events.push({
      kind: "settled",
      blockNumber: settledBlock,
      transactionHash: toHex(settledBlock, { size: 32 }),
      logIndex: 1,
      timestamp: 500,
    });
    mockBlocks(CACHED_HEAD + 1n);
    mockLogs();

    const snapshot = await loadSwapHistory(BASE_SWAP.user, previous);

    expect(snapshot.swaps).toEqual(previous.swaps);
    expect(rpc.getLogs).toHaveBeenCalledTimes(1);
    expect(rpc.getBlock).not.toHaveBeenCalledWith({ blockNumber: settledBlock });
  });

  it("continues discovering intents after an initially empty history scan", async () => {
    const previous = cachedSnapshot([]);
    mockBlocks(CACHED_HEAD + 1n);
    mockLogs({ IntentCreated: [creationLog(CACHED_HEAD + 1n, NEW_SWAP_ID)] });

    const snapshot = await loadSwapHistory(BASE_SWAP.user, previous);

    expect(snapshot.swaps[0]?.swapId).toBe(NEW_SWAP_ID);
    expect(rpc.getLogs.mock.calls[0]?.[0].fromBlock).toBe(CACHED_HEAD - 11n);
  });

  it("does not reuse one wallet's cursor for another wallet", async () => {
    const otherUser = "0x2222222222222222222222222222222222222222";
    mockBlocks(CACHED_HEAD + 1n);
    mockLogs();

    const snapshot = await loadSwapHistory(otherUser, cachedSnapshot());

    expect(snapshot.user).toBe(otherUser);
    expect(snapshot.swaps).toEqual([]);
    expect(rpc.getLogs.mock.calls[0]?.[0].fromBlock).toBe(CONTRACT_DEPLOYMENT_BLOCK);
  });
});

import {
  hexToString,
  type Address,
  type Hash,
  type Hex,
} from "viem";

import {
  BEST_BID_CHANGED_EVENT,
  CONTRACT_ADDRESS,
  CONTRACT_DEPLOYMENT_BLOCK,
  EXPECTED_DEPLOYMENT,
  INTENT_CREATED_EVENT,
  SWAP_EXPIRED_EVENT,
  SWAP_SETTLED_EVENT,
} from "./contract";
import { publicClient } from "./ethereum";

const LOG_BLOCK_RANGE = 10_000n;
const REORG_OVERLAP_BLOCKS = 12n;

export type SwapStatus =
  | "auction"
  | "settlement"
  | "refundable"
  | "settled"
  | "refunded";

export interface HistoryEvent {
  kind: "created" | "bid" | "settled" | "expired";
  transactionHash: Hash;
  blockNumber: bigint;
  logIndex: number;
  timestamp?: number;
  solver?: Address;
  xmrAmount?: bigint;
  paymentTxid?: Hex;
}

export interface SwapHistory {
  swapId: Hex;
  user: Address;
  recipientAddress: string;
  ethPrincipal: bigint;
  minimumXmrAmount: bigint;
  minimumPaymentHeight: bigint;
  randomxDifficulty: bigint;
  auctionEndTimestamp: number;
  deadlineTimestamp: number;
  events: HistoryEvent[];
}

export interface SwapHistorySnapshot {
  user: Address;
  swaps: SwapHistory[];
  blockNumber: bigint;
  blockHash: Hash;
  blockTimestamp: number;
  checkpointBlockNumber: bigint;
  checkpointBlockHash: Hash;
}

async function collectInChunks<T>(
  fromBlock: bigint,
  toBlock: bigint,
  query: (rangeStart: bigint, rangeEnd: bigint) => Promise<readonly T[]>,
): Promise<T[]> {
  const collected: T[] = [];
  for (let rangeStart = fromBlock; rangeStart <= toBlock; rangeStart += LOG_BLOCK_RANGE) {
    const rangeEnd =
      rangeStart + LOG_BLOCK_RANGE - 1n < toBlock
        ? rangeStart + LOG_BLOCK_RANGE - 1n
        : toBlock;
    collected.push(...(await query(rangeStart, rangeEnd)));
  }
  return collected;
}

function eventPosition(left: HistoryEvent, right: HistoryEvent): number {
  if (left.blockNumber !== right.blockNumber) return left.blockNumber < right.blockNumber ? -1 : 1;
  return left.logIndex - right.logIndex;
}

async function addEventTimestamps(swaps: SwapHistory[]): Promise<void> {
  const blocks = new Set<bigint>();
  swaps.forEach((swap) =>
    swap.events.forEach((event) => {
      if (event.kind !== "created" && event.timestamp === undefined) blocks.add(event.blockNumber);
    }),
  );

  const timestamps = new Map<bigint, number>();
  for (const blockNumber of blocks) {
    // Older events retain their timestamp in the snapshot. Replayed events must
    // use fresh block data: a block-number-only cache is unsafe across reorgs.
    const block = await publicClient.getBlock({ blockNumber });
    timestamps.set(blockNumber, Number(block.timestamp));
  }

  swaps.forEach((swap) =>
    swap.events.forEach((event) => {
      if (event.timestamp !== undefined) return;
      if (event.kind === "created") {
        event.timestamp = swap.auctionEndTimestamp - EXPECTED_DEPLOYMENT.auctionSeconds;
      } else {
        event.timestamp = timestamps.get(event.blockNumber);
      }
    }),
  );
}

export async function loadSwapHistory(
  user: Address,
  previous?: SwapHistorySnapshot,
): Promise<SwapHistorySnapshot> {
  // Status transitions must use the same chain snapshot as the event scan,
  // rather than advancing old event data using the browser's clock.
  const block = await publicClient.getBlock({ blockTag: "latest" });
  const latestBlock = block.number;
  let cached = previous?.user.toLowerCase() === user.toLowerCase() ? previous : undefined;
  if (cached?.blockNumber === latestBlock && cached.blockHash === block.hash) return cached;

  let scanFromBlock = CONTRACT_DEPLOYMENT_BLOCK;
  if (cached && latestBlock >= cached.checkpointBlockNumber) {
    const checkpoint = await publicClient.getBlock({ blockNumber: cached.checkpointBlockNumber });
    if (checkpoint.hash === cached.checkpointBlockHash) {
      const overlapStart = cached.checkpointBlockNumber + 1n;
      if (overlapStart > scanFromBlock) scanFromBlock = overlapStart;
    } else {
      cached = undefined; // The reorg reached the retained prefix: reload it too.
    }
  } else {
    cached = undefined;
  }

  const swapsById = new Map<Hex, SwapHistory>();
  for (const swap of cached?.swaps ?? []) {
    const creation = swap.events.find(({ kind }) => kind === "created");
    if (!creation || creation.blockNumber >= scanFromBlock) continue;
    swapsById.set(swap.swapId, {
      ...swap,
      // Replace the overlap, rather than appending to it. This also removes
      // orphaned bids/settlements/refunds and leaves the previous snapshot intact.
      events: swap.events
        .filter(({ blockNumber }) => blockNumber < scanFromBlock)
        .map((event) => ({ ...event })),
    });
  }

  const creationLogs = await collectInChunks(
    scanFromBlock,
    latestBlock,
    (fromBlock, toBlock) =>
      publicClient.getLogs({
        address: CONTRACT_ADDRESS,
        event: INTENT_CREATED_EVENT,
        args: { user },
        fromBlock,
        toBlock,
        strict: true,
      }),
  );

  for (const creation of creationLogs) {
    const { args } = creation;
    swapsById.set(args.swapId, {
      swapId: args.swapId,
      user: args.user,
      recipientAddress: hexToString(args.recipientAddress),
      ethPrincipal: args.ethPrincipal,
      minimumXmrAmount: args.minXmrAmount,
      minimumPaymentHeight: args.minPaymentHeight,
      randomxDifficulty: args.randomxDifficulty,
      auctionEndTimestamp: Number(args.auctionEndTimestamp),
      deadlineTimestamp: Number(args.deadlineTimestamp),
      events: [{
        kind: "created",
        transactionHash: creation.transactionHash,
        blockNumber: creation.blockNumber,
        logIndex: creation.logIndex,
      }],
    });
  }

  // Terminal swaps in the retained prefix cannot change unless that prefix is
  // reorged. Recent terminal events were removed above and will be fetched again.
  const activeSwaps = [...swapsById.values()].filter(
    (swap) => !swap.events.some(({ kind }) => kind === "settled" || kind === "expired"),
  );
  const swapIds = activeSwaps.map(({ swapId }) => swapId);
  const firstCreationBlock = activeSwaps.reduce((earliest, swap) => {
    const creation = swap.events.find(({ kind }) => kind === "created");
    return creation && creation.blockNumber < earliest ? creation.blockNumber : earliest;
  }, latestBlock);
  const lifecycleFromBlock = firstCreationBlock > scanFromBlock ? firstCreationBlock : scanFromBlock;
  const [bidLogs, settledLogs, expiredLogs] = swapIds.length === 0 ? [[], [], []] as const : await Promise.allSettled([
    collectInChunks(lifecycleFromBlock, latestBlock, (rangeStart, rangeEnd) =>
      publicClient.getLogs({
        address: CONTRACT_ADDRESS,
        event: BEST_BID_CHANGED_EVENT,
        args: { swapId: swapIds },
        fromBlock: rangeStart,
        toBlock: rangeEnd,
        strict: true,
      }),
    ),
    collectInChunks(lifecycleFromBlock, latestBlock, (rangeStart, rangeEnd) =>
      publicClient.getLogs({
        address: CONTRACT_ADDRESS,
        event: SWAP_SETTLED_EVENT,
        args: { swapId: swapIds },
        fromBlock: rangeStart,
        toBlock: rangeEnd,
        strict: true,
      }),
    ),
    collectInChunks(lifecycleFromBlock, latestBlock, (rangeStart, rangeEnd) =>
      publicClient.getLogs({
        address: CONTRACT_ADDRESS,
        event: SWAP_EXPIRED_EVENT,
        args: { swapId: swapIds },
        fromBlock: rangeStart,
        toBlock: rangeEnd,
        strict: true,
      }),
    ),
  ]).then(([bids, settlements, expirations]) => {
    // Finish all readers before releasing the shared refresh, even on failure.
    if (bids.status === "rejected") throw bids.reason;
    if (settlements.status === "rejected") throw settlements.reason;
    if (expirations.status === "rejected") throw expirations.reason;
    return [bids.value, settlements.value, expirations.value] as const;
  });

  bidLogs.forEach((log) => {
    swapsById.get(log.args.swapId)?.events.push({
      kind: "bid",
      transactionHash: log.transactionHash,
      blockNumber: log.blockNumber,
      logIndex: log.logIndex,
      solver: log.args.bestSolver,
      xmrAmount: log.args.bidXmrAmount,
    });
  });
  settledLogs.forEach((log) => {
    swapsById.get(log.args.swapId)?.events.push({
      kind: "settled",
      transactionHash: log.transactionHash,
      blockNumber: log.blockNumber,
      logIndex: log.logIndex,
      paymentTxid: log.args.txid,
    });
  });
  expiredLogs.forEach((log) => {
    swapsById.get(log.args.swapId)?.events.push({
      kind: "expired",
      transactionHash: log.transactionHash,
      blockNumber: log.blockNumber,
      logIndex: log.logIndex,
    });
  });

  const swaps = [...swapsById.values()];
  for (const swap of swaps) {
    const uniqueEvents = new Map(
      swap.events.map((event) => [`${event.transactionHash.toLowerCase()}-${event.logIndex}`, event]),
    );
    swap.events = [...uniqueEvents.values()].sort(eventPosition);
  }

  await addEventTimestamps(swaps);
  const checkpointBlockNumber = latestBlock > REORG_OVERLAP_BLOCKS ? latestBlock - REORG_OVERLAP_BLOCKS : 0n;
  const checkpoint = await publicClient.getBlock({ blockNumber: checkpointBlockNumber });
  const confirmedHead = await publicClient.getBlock({ blockNumber: latestBlock });
  if (confirmedHead.hash !== block.hash) {
    throw new Error("Ethereum reorganized during the history scan. History will be retried.");
  }
  return {
    user,
    blockNumber: latestBlock,
    blockHash: block.hash,
    blockTimestamp: Number(block.timestamp),
    checkpointBlockNumber,
    checkpointBlockHash: checkpoint.hash,
    swaps: swaps.sort((left, right) =>
      left.auctionEndTimestamp > right.auctionEndTimestamp ? -1 : 1,
    ),
  };
}

/** Use the timestamp of the last scanned block, not wall-clock time. */
export function deriveSwapStatus(swap: SwapHistory, chainTimestamp: number): SwapStatus {
  if (swap.events.some(({ kind }) => kind === "settled")) return "settled";
  if (swap.events.some(({ kind }) => kind === "expired")) return "refunded";
  if (chainTimestamp < swap.auctionEndTimestamp) return "auction";
  const hasBid = swap.events.some(({ kind }) => kind === "bid");
  if (!hasBid || chainTimestamp >= swap.deadlineTimestamp) return "refundable";
  return "settlement";
}

export function currentWinningBid(swap: SwapHistory): HistoryEvent | undefined {
  for (let index = swap.events.length - 1; index >= 0; index -= 1) {
    const event = swap.events[index];
    if (event?.kind === "bid") return event;
  }
  return undefined;
}

export function transactionUrl(hash: Hash): string {
  return `https://etherscan.io/tx/${hash}`;
}

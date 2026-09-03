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
      if (event.kind !== "created") blocks.add(event.blockNumber);
    }),
  );

  const timestamps = new Map<bigint, number>();
  const pendingBlocks = [...blocks];
  for (let offset = 0; offset < pendingBlocks.length; offset += 6) {
    const batch = pendingBlocks.slice(offset, offset + 6);
    const loaded = await Promise.all(
      batch.map(async (blockNumber) => ({
        blockNumber,
        block: await publicClient.getBlock({ blockNumber }),
      })),
    );
    loaded.forEach(({ blockNumber, block }) => timestamps.set(blockNumber, Number(block.timestamp)));
  }

  swaps.forEach((swap) =>
    swap.events.forEach((event) => {
      if (event.kind === "created") {
        event.timestamp = swap.auctionEndTimestamp - EXPECTED_DEPLOYMENT.auctionSeconds;
      } else {
        event.timestamp = timestamps.get(event.blockNumber);
      }
    }),
  );
}

export async function loadSwapHistory(user: Address): Promise<SwapHistory[]> {
  const latestBlock = await publicClient.getBlockNumber();
  const creationLogs = await collectInChunks(
    CONTRACT_DEPLOYMENT_BLOCK,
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

  const swaps: SwapHistory[] = [];
  for (const creation of creationLogs) {
    const { args } = creation;
    const fromBlock = creation.blockNumber;
    const [bidLogs, settledLogs, expiredLogs] = await Promise.all([
      collectInChunks(fromBlock, latestBlock, (rangeStart, rangeEnd) =>
        publicClient.getLogs({
          address: CONTRACT_ADDRESS,
          event: BEST_BID_CHANGED_EVENT,
          args: { swapId: args.swapId },
          fromBlock: rangeStart,
          toBlock: rangeEnd,
          strict: true,
        }),
      ),
      collectInChunks(fromBlock, latestBlock, (rangeStart, rangeEnd) =>
        publicClient.getLogs({
          address: CONTRACT_ADDRESS,
          event: SWAP_SETTLED_EVENT,
          args: { swapId: args.swapId },
          fromBlock: rangeStart,
          toBlock: rangeEnd,
          strict: true,
        }),
      ),
      collectInChunks(fromBlock, latestBlock, (rangeStart, rangeEnd) =>
        publicClient.getLogs({
          address: CONTRACT_ADDRESS,
          event: SWAP_EXPIRED_EVENT,
          args: { swapId: args.swapId },
          fromBlock: rangeStart,
          toBlock: rangeEnd,
          strict: true,
        }),
      ),
    ]);

    const events: HistoryEvent[] = [
      {
        kind: "created",
        transactionHash: creation.transactionHash,
        blockNumber: creation.blockNumber,
        logIndex: creation.logIndex,
      },
      ...bidLogs.map((log) => ({
        kind: "bid" as const,
        transactionHash: log.transactionHash,
        blockNumber: log.blockNumber,
        logIndex: log.logIndex,
        solver: log.args.bestSolver,
        xmrAmount: log.args.bidXmrAmount,
      })),
      ...settledLogs.map((log) => ({
        kind: "settled" as const,
        transactionHash: log.transactionHash,
        blockNumber: log.blockNumber,
        logIndex: log.logIndex,
        paymentTxid: log.args.txid,
      })),
      ...expiredLogs.map((log) => ({
        kind: "expired" as const,
        transactionHash: log.transactionHash,
        blockNumber: log.blockNumber,
        logIndex: log.logIndex,
      })),
    ];

    swaps.push({
      swapId: args.swapId,
      user: args.user,
      recipientAddress: hexToString(args.recipientAddress),
      ethPrincipal: args.ethPrincipal,
      minimumXmrAmount: args.minXmrAmount,
      minimumPaymentHeight: args.minPaymentHeight,
      randomxDifficulty: args.randomxDifficulty,
      auctionEndTimestamp: Number(args.auctionEndTimestamp),
      deadlineTimestamp: Number(args.deadlineTimestamp),
      events: events.sort(eventPosition),
    });
  }

  await addEventTimestamps(swaps);
  return swaps.sort((left, right) =>
    left.auctionEndTimestamp > right.auctionEndTimestamp ? -1 : 1,
  );
}

export function deriveSwapStatus(swap: SwapHistory, nowSeconds: number): SwapStatus {
  if (swap.events.some(({ kind }) => kind === "settled")) return "settled";
  if (swap.events.some(({ kind }) => kind === "expired")) return "refunded";
  if (nowSeconds < swap.auctionEndTimestamp) return "auction";
  const hasBid = swap.events.some(({ kind }) => kind === "bid");
  if (!hasBid || nowSeconds >= swap.deadlineTimestamp) return "refundable";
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

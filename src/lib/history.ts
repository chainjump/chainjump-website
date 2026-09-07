import { getAddress, type Address, type Hash, type Hex } from "viem";
import { CONTRACT_ADDRESS, CONTRACT_DEPLOYMENT_BLOCK } from "./contract";

export type SwapStatus = "auction" | "settlement" | "refundable" | "settled" | "refunded";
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
  finalizedBlockNumber: bigint;
  indexedAt: number;
  stale: boolean;
}

type ObjectValue = Record<string, unknown>;
function object(value: unknown): ObjectValue {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Malformed history response.");
  return value as ObjectValue;
}
function integer(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) throw new Error("Invalid history timestamp or position.");
  return value;
}
function quantity(value: unknown): bigint {
  if (typeof value !== "string" || !/^(0|[1-9]\d{0,77})$/.test(value) || BigInt(value) >= 1n << 256n) throw new Error("Invalid history quantity.");
  return BigInt(value);
}
function hash(value: unknown): Hash {
  if (typeof value !== "string" || !/^0x[\da-f]{64}$/i.test(value)) throw new Error("Invalid history hash.");
  return value as Hash;
}
function address(value: unknown): Address {
  if (typeof value !== "string" || !/^0x[\da-f]{40}$/i.test(value)) throw new Error("Invalid history account.");
  return getAddress(value.toLowerCase());
}

export function parseHistoryPage(payload: unknown, user: Address): { snapshot: SwapHistorySnapshot; nextCursor: string | null } {
  const page = object(payload);
  if (page.chainId !== 1 || String(page.contract).toLowerCase() !== CONTRACT_ADDRESS.toLowerCase() ||
      quantity(page.deploymentBlock) !== CONTRACT_DEPLOYMENT_BLOCK || address(page.user).toLowerCase() !== user.toLowerCase() ||
      !Array.isArray(page.swaps) || page.swaps.length > 100 || typeof page.stale !== "boolean" ||
      !(page.nextCursor === null || (typeof page.nextCursor === "string" && page.nextCursor.length <= 128))) {
    throw new Error("History is not bound to this wallet and deployment.");
  }
  const blockNumber = quantity(page.blockNumber);
  const blockTimestamp = integer(page.blockTimestamp);
  if (blockNumber < CONTRACT_DEPLOYMENT_BLOCK || quantity(page.finalizedBlockNumber) > blockNumber) throw new Error("Invalid history head.");
  const swaps = page.swaps.map((value): SwapHistory => {
    const swap = object(value);
    if (address(swap.user).toLowerCase() !== user.toLowerCase() || typeof swap.recipientAddress !== "string" ||
        swap.recipientAddress.length !== 95 || !Array.isArray(swap.events) || !swap.events.length) throw new Error("Invalid indexed swap.");
    const events = swap.events.map((value): HistoryEvent => {
      const event = object(value);
      if (!["created", "bid", "settled", "expired"].includes(String(event.kind))) throw new Error("Invalid history event.");
      const number = quantity(event.blockNumber);
      const timestamp = integer(event.timestamp);
      if (number < CONTRACT_DEPLOYMENT_BLOCK || number > blockNumber || timestamp > blockTimestamp) throw new Error("Event is outside its snapshot.");
      return { kind: event.kind as HistoryEvent["kind"], transactionHash: hash(event.transactionHash),
        blockNumber: number, logIndex: integer(event.logIndex), timestamp,
        ...(event.kind === "bid" ? { solver: address(event.solver), xmrAmount: quantity(event.xmrAmount) } : {}),
        ...(event.kind === "settled" ? { paymentTxid: hash(event.paymentTxid) } : {}) };
    });
    if (events[0]?.kind !== "created" || events.slice(1).some((event, i) => event.kind === "created" ||
        event.blockNumber < events[i]!.blockNumber || (event.blockNumber === events[i]!.blockNumber && event.logIndex <= events[i]!.logIndex))) {
      throw new Error("Indexed event order is invalid.");
    }
    return { swapId: hash(swap.swapId), user: address(swap.user), recipientAddress: swap.recipientAddress,
      ethPrincipal: quantity(swap.ethPrincipal), minimumXmrAmount: quantity(swap.minimumXmrAmount),
      minimumPaymentHeight: quantity(swap.minimumPaymentHeight), randomxDifficulty: quantity(swap.randomxDifficulty),
      auctionEndTimestamp: integer(swap.auctionEndTimestamp), deadlineTimestamp: integer(swap.deadlineTimestamp), events };
  });
  return { snapshot: { user, swaps, blockNumber, blockHash: hash(page.blockHash), blockTimestamp,
    finalizedBlockNumber: quantity(page.finalizedBlockNumber), indexedAt: integer(page.indexedAt), stale: page.stale },
    nextCursor: page.nextCursor as string | null };
}

export async function loadSwapHistory(user: Address): Promise<SwapHistorySnapshot> {
  // Pages are read only from the persistent index. No wallet address or cache
  // miss can cause this route to backfill or make an upstream RPC call.
  for (let attempt = 0; attempt < 3; attempt++) {
    let cursor: string | null = null;
    let snapshot: SwapHistorySnapshot | undefined;
    const cursors = new Set<string>();
    const swaps = new Set<string>();
    let restart = false;
    do {
      const query = new URLSearchParams({ user, limit: "100", ...(cursor ? { cursor } : {}) });
      const response = await fetch(`/api/history?${query}`, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
      if (response.status === 409) { restart = true; break; }
      if (!response.ok) throw new Error(response.status === 503 ? "History index is synchronizing. Please retry shortly." : "History service is unavailable. Please retry shortly.");
      const page = parseHistoryPage(await response.json(), user);
      if (snapshot && (snapshot.blockHash !== page.snapshot.blockHash || snapshot.blockNumber !== page.snapshot.blockNumber)) {
        restart = true; break;
      }
      if (!snapshot) snapshot = { ...page.snapshot, swaps: [] };
      snapshot.stale ||= page.snapshot.stale;
      for (const swap of page.snapshot.swaps) {
        if (swaps.has(swap.swapId.toLowerCase())) throw new Error("History pagination repeated a swap.");
        swaps.add(swap.swapId.toLowerCase()); snapshot.swaps.push(swap);
      }
      cursor = page.nextCursor;
      if (cursor) {
        if (cursors.has(cursor)) throw new Error("History pagination did not advance.");
        cursors.add(cursor);
      }
    } while (cursor);
    if (!restart && snapshot) return snapshot;
  }
  throw new Error("History changed during loading. Please retry.");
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
  for (let index = swap.events.length - 1; index >= 0; index--) if (swap.events[index]?.kind === "bid") return swap.events[index];
  return undefined;
}

export function transactionUrl(hash: Hash): string { return `https://etherscan.io/tx/${hash}`; }

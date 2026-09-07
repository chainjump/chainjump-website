import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toHex } from "viem";
import { CONTRACT_ADDRESS, CONTRACT_DEPLOYMENT_BLOCK } from "./contract";
import { deriveSwapStatus, loadSwapHistory, parseHistoryPage, type SwapHistory } from "./history";

const USER = "0x1111111111111111111111111111111111111111";
const HASH = toHex(1n, { size: 32 });
const BASE_SWAP: SwapHistory = {
  swapId: HASH, user: USER, recipientAddress: "4".repeat(95), ethPrincipal: 1n, minimumXmrAmount: 1n,
  minimumPaymentHeight: 1n, randomxDifficulty: 1n, auctionEndTimestamp: 100, deadlineTimestamp: 3700,
  events: [{ kind: "created", transactionHash: HASH, blockNumber: CONTRACT_DEPLOYMENT_BLOCK, logIndex: 0, timestamp: 39 }],
};
function page(swaps = [BASE_SWAP]) {
  return JSON.parse(JSON.stringify({ chainId: 1, contract: CONTRACT_ADDRESS, deploymentBlock: CONTRACT_DEPLOYMENT_BLOCK,
    user: USER, blockNumber: CONTRACT_DEPLOYMENT_BLOCK + 5n, blockHash: HASH, blockTimestamp: 99,
    indexedAt: Date.now(), stale: false, swaps, nextCursor: null },
  (_, value) => typeof value === "bigint" ? value.toString() : value));
}
const fetchMock = vi.fn();
beforeEach(() => { vi.resetAllMocks(); vi.stubGlobal("fetch", fetchMock); });
afterEach(() => vi.unstubAllGlobals());

describe("swap lifecycle derivation", () => {
  it("uses chain timestamps for auction and no-bid refunds", () => {
    expect(deriveSwapStatus(BASE_SWAP, 99)).toBe("auction");
    expect(deriveSwapStatus(BASE_SWAP, 100)).toBe("refundable");
  });
  it("derives winning settlement and deadline refund states", () => {
    const swap: SwapHistory = { ...BASE_SWAP, events: [...BASE_SWAP.events, { kind: "bid", transactionHash: HASH, blockNumber: CONTRACT_DEPLOYMENT_BLOCK + 1n, logIndex: 0 }] };
    expect(deriveSwapStatus(swap, 100)).toBe("settlement");
    expect(deriveSwapStatus(swap, 3700)).toBe("refundable");
  });
  it.each(["settled", "expired"] as const)("prioritizes %s events", (kind) => {
    const swap: SwapHistory = { ...BASE_SWAP, events: [...BASE_SWAP.events, { kind, transactionHash: HASH, blockNumber: CONTRACT_DEPLOYMENT_BLOCK + 1n, logIndex: 0 }] };
    expect(deriveSwapStatus(swap, 10000)).toBe(kind === "settled" ? "settled" : "refunded");
  });
});

describe("indexed history", () => {
  it("reads the same-origin index and retains snapshot freshness and bigint amounts", async () => {
    fetchMock.mockResolvedValue(Response.json(page()));
    const result = await loadSwapHistory(USER);
    expect(result.swaps).toEqual([BASE_SWAP]);
    expect(result.blockTimestamp).toBe(99);
    expect(result.stale).toBe(false);
    expect(result).not.toHaveProperty("finalizedBlockNumber");
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining(`/api/history?user=${USER}`), expect.objectContaining({ cache: "no-store" }));
  });
  it("supports wallets with no events without a public RPC scan", async () => {
    fetchMock.mockResolvedValue(Response.json(page([])));
    await expect(loadSwapHistory(USER)).resolves.toMatchObject({ swaps: [] });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("loads multiple pages at one coherent head", async () => {
    const first = { ...page(), nextCursor: "next" };
    const second = page([{ ...BASE_SWAP, swapId: toHex(2n, { size: 32 }) }]);
    fetchMock.mockResolvedValueOnce(Response.json(first)).mockResolvedValueOnce(Response.json(second));
    await expect(loadSwapHistory(USER)).resolves.toMatchObject({ swaps: [BASE_SWAP, { ...BASE_SWAP, swapId: toHex(2n, { size: 32 }) }] });
    expect(fetchMock.mock.calls[1]![0]).toContain("cursor=next");
  });
  it("restarts pagination after a reorg or changing snapshot", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ ...page(), nextCursor: "next" }))
      .mockResolvedValueOnce(new Response("", { status: 409 })).mockResolvedValueOnce(Response.json(page()));
    await expect(loadSwapHistory(USER)).resolves.toMatchObject({ swaps: [BASE_SWAP] });
    expect(fetchMock.mock.calls[2]![0]).not.toContain("cursor=");
  });
  it("does not cache or coalesce separate history fetches", async () => {
    fetchMock.mockImplementation(async () => Response.json(page()));
    await Promise.all([loadSwapHistory(USER), loadSwapHistory(USER)]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("reports index startup and preserves stale flags", async () => {
    fetchMock.mockResolvedValueOnce(new Response("", { status: 503 }));
    await expect(loadSwapHistory(USER)).rejects.toThrow("synchronizing");
    fetchMock.mockResolvedValueOnce(Response.json({ ...page(), stale: true }));
    await expect(loadSwapHistory(USER)).resolves.toMatchObject({ stale: true });
  });
  it.each(["chainId", "contract", "user", "deploymentBlock"])("rejects the wrong %s binding", (field) => {
    const payload = page(); payload[field] = field === "chainId" ? 2 : "0";
    expect(() => parseHistoryPage(payload, USER)).toThrow();
  });
  it("rejects future events, malformed amounts and repeated pagination", async () => {
    const oldHead = page(); oldHead.blockNumber = String(CONTRACT_DEPLOYMENT_BLOCK - 1n);
    expect(() => parseHistoryPage(oldHead, USER)).toThrow("history head");
    const future = page(); future.swaps[0].events[0].blockNumber = String(CONTRACT_DEPLOYMENT_BLOCK + 100n);
    expect(() => parseHistoryPage(future, USER)).toThrow("outside");
    const invalid = page(); invalid.swaps[0].ethPrincipal = "1.5";
    expect(() => parseHistoryPage(invalid, USER)).toThrow("quantity");
    fetchMock.mockImplementation(async () => Response.json({ ...page(), nextCursor: "again" }));
    await expect(loadSwapHistory(USER)).rejects.toThrow("repeated");
  });
});

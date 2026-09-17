import { afterEach, describe, expect, it, vi } from "vitest";
import { createPublicClient, toHex } from "viem";
import { publicClient, liveRpcTransport } from "./ethereum";
import { rpcRetryAt } from "./rpc-rate-limit";
import { trackTransaction } from "./transaction-tracker";

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
describe("uncached same-origin RPC transport", () => {
  it.each([false, true])("releases queued requests after failures, including cooldowns: %s", async (rateLimited) => {
    vi.useFakeTimers();
    let active = 0;
    let maximum = 0;
    const fetchMock = vi.fn(async (_url: unknown, options: RequestInit | undefined) => {
      const body = JSON.parse(String(options?.body));
      const first = fetchMock.mock.calls.length === 1;
      maximum = Math.max(maximum, ++active);
      try {
        await new Promise((resolve) => setTimeout(resolve, 100));
        if (first) return Response.json({ jsonrpc: "2.0", id: body.id, error: { code: -32005, message: "Unavailable" } },
          { status: rateLimited ? 429 : 503, headers: { "retry-after": "60" } });
        return Response.json({ jsonrpc: "2.0", id: body.id, result: "0x1" });
      } finally { active--; }
    });
    vi.stubGlobal("fetch", fetchMock);
    const client = createPublicClient({ cacheTime: 0, transport: liveRpcTransport });
    const requests = Promise.allSettled(Array.from({ length: 9 }, () => client.request({ method: "eth_blockNumber" })));
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    await vi.advanceTimersByTimeAsync(1000);
    const results = await requests;
    expect(maximum).toBe(4);
    expect(fetchMock).toHaveBeenCalledTimes(rateLimited ? 4 : 9);
    expect(results.filter(({ status }) => status === "rejected")).toHaveLength(rateLimited ? 6 : 1);
    await vi.advanceTimersByTimeAsync(60_000);
    const resumed = Promise.all(Array.from({ length: 4 }, () => client.request({ method: "eth_blockNumber" })));
    await vi.advanceTimersByTimeAsync(100);
    await expect(resumed).resolves.toEqual(["0x1", "0x1", "0x1", "0x1"]);
    expect(maximum).toBe(4);
  });

  it("completes five simultaneous confirmation checks within the gateway's four-request limit", async () => {
    vi.useFakeTimers();
    const account = "0x1111111111111111111111111111111111111111";
    const blockHash = toHex(101n, { size: 32 });
    let active = 0;
    let rejected = 0;
    const fetchMock = vi.fn(async (_url: unknown, options: RequestInit | undefined) => {
      const body = JSON.parse(String(options?.body));
      if (active === 4) {
        rejected++;
        return Response.json({ jsonrpc: "2.0", id: body.id, error: { code: -32005, message: "Request limit reached" } },
          { status: 429, headers: { "retry-after": "10" } });
      }
      active++;
      try {
        await new Promise((resolve) => setTimeout(resolve, 100));
        const result = body.method === "eth_getTransactionReceipt"
          ? { transactionHash: body.params[0], blockHash, blockNumber: "0x65", from: account, status: "0x1", logs: [] }
          : { hash: blockHash, number: "0x65", transactions: [] };
        return Response.json({ jsonrpc: "2.0", id: body.id, result });
      } finally { active--; }
    });
    vi.stubGlobal("fetch", fetchMock);
    const completed = vi.fn();
    const trackers = Array.from({ length: 5 }, (_, nonce) => {
      const tracker = trackTransaction({ hash: toHex(BigInt(nonce + 1), { size: 32 }), account, fromBlock: 100n, nonce });
      void tracker.receipt.then(completed);
      return tracker;
    });
    try {
      await vi.advanceTimersByTimeAsync(1000);
      expect(completed).toHaveBeenCalledTimes(5);
      expect(fetchMock).toHaveBeenCalledTimes(10);
      expect(rejected).toBe(0);
    } finally { for (const tracker of trackers) tracker.stop(); }
  });

  it.each(["seconds", "date", "missing"])("honors a 429 with %s Retry-After across different RPC methods", async (kind) => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.UTC(2026, 8, 15, 12));
    const delay = kind === "missing" ? 10_000 : 60_000;
    const deadline = Date.now() + delay;
    const headers = new Headers();
    if (kind !== "missing") headers.set("retry-after", kind === "seconds" ? "60" : new Date(deadline).toUTCString());
    const fetchMock = vi.fn(async (_url: unknown, options: RequestInit | undefined) => {
      const body = JSON.parse(String(options?.body));
      return fetchMock.mock.calls.length === 1
        ? Response.json({ jsonrpc: "2.0", id: body.id, error: { code: -32005, message: "Daily limit reached" } }, { status: 429, headers })
        : Response.json({ jsonrpc: "2.0", id: body.id, result: "0x1" });
    });
    vi.stubGlobal("fetch", fetchMock);
    const client = createPublicClient({ cacheTime: 0, transport: liveRpcTransport });
    const error = await client.getBlockNumber().catch((error: unknown) => error);
    expect(rpcRetryAt(error)).toBe(deadline);
    await expect(client.getGasPrice()).rejects.toThrow("Request limit reached");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.setSystemTime(deadline - 1);
    await expect(client.getBlockNumber()).rejects.toThrow("Request limit reached");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.setSystemTime(deadline);
    await expect(client.getBlockNumber()).resolves.toBe(1n);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("forwards simultaneous identical calls separately, including viem dedupe opt-ins", async () => {
    const fetchMock = vi.fn(async (_url: unknown, options: RequestInit | undefined) => {
      const body = _url instanceof Request ? await _url.json() : JSON.parse(String(options?.body));
      expect(Array.isArray(body)).toBe(false);
      expect(_url instanceof Request ? _url.cache : options?.cache).toBe("no-store");
      await new Promise((resolve) => setTimeout(resolve, 5));
      return Response.json({ jsonrpc: "2.0", id: body.id, result: "0x18b89f0" });
    });
    vi.stubGlobal("fetch", fetchMock);
    await Promise.all([publicClient.request({ method: "eth_blockNumber" }, { dedupe: true }),
      publicClient.request({ method: "eth_blockNumber" }, { dedupe: true })]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await publicClient.getBlockNumber(); await publicClient.getBlockNumber();
    expect(fetchMock).toHaveBeenCalledTimes(4);
    for (const [url] of fetchMock.mock.calls) expect(url instanceof Request ? url.url : String(url)).toContain("/api/rpc");
    expect(publicClient.cacheTime).toBe(0);
  });
});

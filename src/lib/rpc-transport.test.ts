import { afterEach, describe, expect, it, vi } from "vitest";
import { createPublicClient } from "viem";
import { publicClient, liveRpcTransport } from "./ethereum";
import { rpcRetryAt } from "./rpc-rate-limit";

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
describe("uncached same-origin RPC transport", () => {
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

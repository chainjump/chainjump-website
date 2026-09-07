import { afterEach, describe, expect, it, vi } from "vitest";
import { publicClient } from "./ethereum";

afterEach(() => vi.unstubAllGlobals());
describe("uncached same-origin RPC transport", () => {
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

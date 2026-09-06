import { afterEach, describe, expect, it, vi } from "vitest";

import { MONERO_NODES, observeMoneroNetwork } from "./monero-network";

function installWindowTimers() {
  vi.stubGlobal("window", {
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
  });
}

function healthyInfo(height: number, difficulty: bigint) {
  return {
    status: "OK",
    mainnet: true,
    synchronized: true,
    untrusted: false,
    height,
    target_height: 0,
    wide_difficulty: `0x${difficulty.toString(16)}`,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("independent Monero network observation", () => {
  it("uses simple CORS requests and selects the highest next height and difficulty", async () => {
    installWindowTimers();
    const fetchMock = vi.fn(async (input: string | URL | Request, _init?: RequestInit) => {
      const index = MONERO_NODES.findIndex(({ url }) => String(input).startsWith(url));
      return new Response(JSON.stringify(healthyInfo(101 + (index % 2), 120n + BigInt(index))), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const observation = await observeMoneroNetwork();

    expect(observation.minimumPaymentHeight).toBe(102n);
    expect(observation.networkDifficulty).toBe(124n);
    expect(observation.sources).toHaveLength(MONERO_NODES.length);
    expect(fetchMock).toHaveBeenCalledTimes(MONERO_NODES.length);
    for (const [, init] of fetchMock.mock.calls) {
      expect(init?.method).toBe("POST");
      expect(init?.headers).toBeUndefined();
    }
  });

  it("refuses to create terms when fewer than three daemons are healthy", async () => {
    installWindowTimers();
    let requestIndex = 0;
    vi.stubGlobal("fetch", vi.fn(async () => {
      requestIndex += 1;
      if (requestIndex > 2) throw new Error("offline");
      return new Response(JSON.stringify(healthyInfo(200, 500n)), { status: 200 });
    }));

    await expect(observeMoneroNetwork()).rejects.toThrow("at least 3 are required");
  });

  it("rejects a difficulty outlier even when every node reports the same height", async () => {
    installWindowTimers();
    let requestIndex = 0;
    vi.stubGlobal("fetch", vi.fn(async () => {
      const difficulty = requestIndex++ === 0 ? 1n << 100n : 500n;
      return new Response(JSON.stringify(healthyInfo(200, difficulty)), { status: 200 });
    }));

    await expect(observeMoneroNetwork()).rejects.toThrow("disagree on difficulty");
  });

  it("allows the 10% tolerance boundary without accepting larger spreads", async () => {
    installWindowTimers();
    let requestIndex = 0;
    vi.stubGlobal("fetch", vi.fn(async () => {
      const difficulty = requestIndex++ === 0 ? 550n : 500n;
      return new Response(JSON.stringify(healthyInfo(200, difficulty)), { status: 200 });
    }));

    expect((await observeMoneroNetwork()).networkDifficulty).toBe(550n);
  });

  it.each([0n, 1n << 128n])("does not count invalid difficulty %s toward the quorum", async (difficulty) => {
    installWindowTimers();
    let requestIndex = 0;
    vi.stubGlobal("fetch", vi.fn(async () => {
      return new Response(JSON.stringify(healthyInfo(200, requestIndex++ < 3 ? difficulty : 500n)), {
        status: 200,
      });
    }));

    await expect(observeMoneroNetwork()).rejects.toThrow("at least 3 are required");
  });
});

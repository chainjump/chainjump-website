import { afterEach, describe, expect, it, vi } from "vitest";

import { browserWalletClient, maximumIntentValue, prepareRefund, publicClient } from "./ethereum";
import { CONTRACT_ADDRESS } from "./contract";
import { RpcRateLimitError } from "./rpc-rate-limit";

afterEach(() => vi.restoreAllMocks());

it("prepares quota-blocked refunds through the mainnet wallet without signing or using another website RPC", async () => {
  vi.spyOn(publicClient, "simulateContract").mockRejectedValue(new RpcRateLimitError(Date.now() + 60_000));
  const block = vi.spyOn(publicClient, "getBlockNumber");
  const request = vi.fn(async ({ method, params }: { method: string; params?: unknown[] }) => {
    if (method === "eth_chainId") return "0x1";
    if (method === "eth_call") {
      expect(params?.[0]).toMatchObject({ to: CONTRACT_ADDRESS });
      return "0x";
    }
    if (method === "eth_blockNumber") return "0x123";
    throw new Error(`Unexpected wallet method: ${method}`);
  });
  const result = await prepareRefund({ request } as unknown as EthereumProvider,
    "0x1111111111111111111111111111111111111111", `0x${"11".repeat(32)}`);
  expect(result.fromBlock).toBe(0x123n);
  expect(result.request.functionName).toBe("expire");
  expect(block).not.toHaveBeenCalled();
  expect(request.mock.calls.map(([call]) => call.method)).toEqual(["eth_chainId", "eth_call", "eth_blockNumber"]);
});

it("never uses the wallet fallback for contract errors or on another network", async () => {
  const simulate = vi.spyOn(publicClient, "simulateContract").mockRejectedValue(new Error("contract reverted"));
  const request = vi.fn(async () => "0xa");
  const provider = { request } as unknown as EthereumProvider;
  const account = "0x1111111111111111111111111111111111111111";
  const swap = `0x${"11".repeat(32)}` as const;
  await expect(prepareRefund(provider, account, swap)).rejects.toThrow("contract reverted");
  expect(request).not.toHaveBeenCalled();
  simulate.mockRejectedValue(new RpcRateLimitError(Date.now() + 60_000));
  await expect(prepareRefund(provider, account, swap)).rejects.toThrow("Ethereum mainnet");
  expect(request).toHaveBeenCalledTimes(1);
});

it("keeps wallet submissions pinned to mainnet without a browser RPC quorum", async () => {
  const request = vi.fn(async ({ method }: { method: string }) => {
    if (method === "eth_chainId") return "0xa";
    throw new Error(`Unexpected wallet method: ${method}`);
  });
  const provider = { request } as unknown as EthereumProvider;
  const wallet = browserWalletClient(provider, "0x1111111111111111111111111111111111111111");
  await expect(wallet.sendTransaction({ to: CONTRACT_ADDRESS, value: 1n })).rejects.toThrow(/does not match/);
  expect(request.mock.calls.some(([call]) => call.method === "eth_chainId")).toBe(true);
  expect(request.mock.calls.some(([call]) => call.method === "eth_sendTransaction")).toBe(false);
});

describe("maximum intent value", () => {
  it("reserves twice the estimated create-intent fee", () => {
    expect(maximumIntentValue(1_000_000_000_000_000_000n, 100_000n, 10_000_000_000n)).toBe(
      998_000_000_000_000_000n,
    );
  });

  it("rejects a balance that cannot cover the gas reserve", () => {
    expect(() => maximumIntentValue(1_000n, 100n, 10n)).toThrow("too low");
  });
});

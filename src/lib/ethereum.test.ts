import { describe, expect, it, vi } from "vitest";

import { browserWalletClient, maximumIntentValue } from "./ethereum";
import { CONTRACT_ADDRESS } from "./contract";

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

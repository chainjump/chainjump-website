import { beforeEach, describe, expect, it, vi } from "vitest";
import { keccak256, type Hex } from "viem";

import {
  CONTRACT_ADDRESS,
  CONTRACT_DEPLOYMENT_BLOCK,
  CONTRACT_URL,
  EXPECTED_DEPLOYMENT,
  EXPECTED_RUNTIME_CODE_HASH,
} from "./contract";
import { attestDeployment } from "./ethereum";
import deployment from "./fixtures/v05-mainnet-deployment.json";

const clients = vi.hoisted(() => Array.from({ length: 4 }, () => ({
  getChainId: vi.fn(),
  getBytecode: vi.fn(),
  readContract: vi.fn(),
})));

vi.mock("viem", async (importOriginal) => {
  const actual = await importOriginal<typeof import("viem")>();
  let nextClient = 0;
  return {
    ...actual,
    createPublicClient: vi.fn(() => clients[nextClient++]),
  };
});

// The fourth client is the ordinary fallback reader, not an attestation vote.
const attesters = clients.slice(0, 3);
const getters = {
  intentCounter: 20n,
  BOND_BPS: deployment.parameters.bondBps,
  AUCTION_SECONDS: deployment.parameters.auctionSeconds,
  MIN_SETTLEMENT_WINDOW_SECONDS: deployment.parameters.minimumSettlementWindowSeconds,
  MAX_SETTLEMENT_WINDOW_SECONDS: deployment.parameters.maximumSettlementWindowSeconds,
} as const;
type Getter = keyof typeof getters;

beforeEach(() => {
  vi.resetAllMocks();
  for (const client of clients) {
    client.getChainId.mockResolvedValue(deployment.chainId);
    client.getBytecode.mockResolvedValue(deployment.runtimeBytecode);
    client.readContract.mockImplementation(async ({ functionName }: { functionName: Getter }) =>
      getters[functionName],
    );
  }
});

describe("reviewed v0.5 mainnet deployment", () => {
  it("keeps the address, history start, and exact runtime pinned to the verified record", () => {
    expect(CONTRACT_ADDRESS).toBe(deployment.address);
    expect(CONTRACT_DEPLOYMENT_BLOCK).toBe(BigInt(deployment.deploymentBlock));
    expect(EXPECTED_RUNTIME_CODE_HASH).toBe(deployment.runtimeCodeHash);
    expect(keccak256(deployment.runtimeBytecode as Hex)).toBe(EXPECTED_RUNTIME_CODE_HASH);
    expect(CONTRACT_URL).toBe(`https://etherscan.io/address/${deployment.address}`);
    expect(EXPECTED_DEPLOYMENT).toMatchObject({
      chainId: deployment.chainId,
      bondBps: deployment.parameters.bondBps,
      auctionSeconds: deployment.parameters.auctionSeconds,
      minimumSettlementWindowSeconds: deployment.parameters.minimumSettlementWindowSeconds,
      maximumSettlementWindowSeconds: deployment.parameters.maximumSettlementWindowSeconds,
    });
  });

  it("attests the real deployed runtime and reads only the new contract", async () => {
    await expect(attestDeployment()).resolves.toEqual({
      intentCounter: 20n,
      bondBps: 500,
      auctionSeconds: 61,
      minimumSettlementWindowSeconds: 3_600,
      maximumSettlementWindowSeconds: 86_400,
      rpcSourceCount: 3,
    });
    for (const client of attesters) {
      expect(client.getBytecode).toHaveBeenCalledWith({ address: deployment.address });
      expect(client.readContract).toHaveBeenCalledTimes(5);
      for (const [request] of client.readContract.mock.calls) {
        expect(request.address).toBe(deployment.address);
      }
    }
  });

  it("continues with two verified providers when the third is unavailable", async () => {
    attesters[0]!.getChainId.mockRejectedValue(new Error("RPC unavailable"));
    await expect(attestDeployment()).resolves.toMatchObject({ rpcSourceCount: 2 });
  });

  it("does not count an unreviewed runtime toward the two-provider requirement", async () => {
    attesters[0]!.getBytecode.mockResolvedValue("0x6000");
    await expect(attestDeployment()).resolves.toMatchObject({ rpcSourceCount: 2 });
    attesters[1]!.getBytecode.mockResolvedValue("0x6000");
    await expect(attestDeployment()).rejects.toThrow("Only 1 of 3");
  });

  it("does not enable the contract with only one reachable provider", async () => {
    attesters[0]!.getChainId.mockRejectedValue(new Error("RPC unavailable"));
    attesters[1]!.getChainId.mockRejectedValue(new Error("RPC unavailable"));
    await expect(attestDeployment()).rejects.toThrow("Only 1 of 3");
  });

  it("rejects a wrong chain even when the runtime and getters match", async () => {
    for (const client of attesters) client.getChainId.mockResolvedValue(11155111);
    await expect(attestDeployment()).rejects.toThrow("Only 0 of 3");
  });

  it("rejects missing bytecode", async () => {
    for (const client of attesters) client.getBytecode.mockResolvedValue(undefined);
    await expect(attestDeployment()).rejects.toThrow("Only 0 of 3");
  });

  it.each([
    "BOND_BPS",
    "AUCTION_SECONDS",
    "MIN_SETTLEMENT_WINDOW_SECONDS",
    "MAX_SETTLEMENT_WINDOW_SECONDS",
  ] as const)("rejects a mismatched %s getter", async (changedGetter) => {
    for (const client of attesters) {
      client.readContract.mockImplementation(async ({ functionName }: { functionName: Getter }) =>
        functionName === changedGetter ? 0 : getters[functionName],
      );
    }
    await expect(attestDeployment()).rejects.toThrow("Only 0 of 3");
  });
});

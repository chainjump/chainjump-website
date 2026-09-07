import { describe, expect, it } from "vitest";
import { keccak256, type Hex } from "viem";
import {
  CONTRACT_ADDRESS,
  CONTRACT_DEPLOYMENT_BLOCK,
  CONTRACT_URL,
  EXPECTED_DEPLOYMENT,
  EXPECTED_RUNTIME_CODE_HASH,
} from "./contract";
import deployment from "./fixtures/v05-mainnet-deployment.json";

describe("reviewed v0.5 mainnet deployment bindings", () => {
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
});

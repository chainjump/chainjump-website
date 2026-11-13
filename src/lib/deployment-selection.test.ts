import { afterEach, describe, expect, it, vi } from "vitest";
import september from "./fixtures/v05-mainnet-deployment.json";
import current from "./fixtures/mainnet-deployment.json";

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe("deployment selection", () => {
  it("binds September history, refunds and pending records together and disables new swaps", async () => {
    vi.stubGlobal("window", { location: { pathname: "/september/" } });
    const contract = await import("./contract");
    expect(contract.CONTRACT_ADDRESS).toBe(september.address);
    expect(contract.CONTRACT_DEPLOYMENT_BLOCK).toBe(BigInt(september.deploymentBlock));
    expect(contract.EXPECTED_RUNTIME_CODE_HASH).toBe(september.runtimeCodeHash);
    expect(contract.API_PREFIX).toBe("/september/api");
    expect((await import("./pending-transactions")).PENDING_STORAGE_KEY).toBe("chainjump.pending.v1");
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    expect(await (await import("./availability")).newSwapsEnabled()).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("does not select an old deployment for an unrelated path", async () => {
    vi.stubGlobal("window", { location: { pathname: "/september-other/" } });
    const contract = await import("./contract");
    expect(contract.CONTRACT_ADDRESS).toBe(current.address);
    expect(contract.API_PREFIX).toBe("/api");
    expect((await import("./pending-transactions")).PENDING_STORAGE_KEY).toBe(`chainjump.pending.v1.${current.address}`);
  });
});

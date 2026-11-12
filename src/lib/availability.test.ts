import { afterEach, expect, it, vi } from "vitest";
import { newSwapsEnabled, requireNewSwapsEnabled } from "./availability";

afterEach(() => vi.unstubAllGlobals());

it("requires explicit enabled status from a healthy API", async () => {
  for (const status of [{}, { healthy: true }, { healthy: false, swapsEnabled: true },
    { healthy: true, swapsEnabled: "true" }, { healthy: true, swapsEnabled: false }]) {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(status))));
    expect(await newSwapsEnabled()).toBe(false);
  }
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ healthy: true, swapsEnabled: true }))));
  expect(await newSwapsEnabled()).toBe(true);
});

it("blocks a new signature when service status is unavailable or paused", async () => {
  for (const reply of [() => Promise.reject(new Error("offline")),
    async () => new Response("not json"), async () => new Response("{}", { status: 503 }),
    async () => new Response(JSON.stringify({ healthy: true, swapsEnabled: false }))]) {
    vi.stubGlobal("fetch", vi.fn(reply));
    await expect(requireNewSwapsEnabled()).rejects.toThrow("New swaps are paused");
  }
});

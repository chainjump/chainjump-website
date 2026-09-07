import { test } from "node:test";
import assert from "node:assert/strict";
import { verifyDeployment } from "./event-index.mjs";
import { CONTRACT, DEPLOYMENT, FIRST_BLOCK, hex } from "./protocol.mjs";

function fixture(overrides = {}) {
  const calls = [];
  const replies = {
    eth_chainId: "0x1",
    eth_getCode: DEPLOYMENT.runtimeBytecode,
    eth_getBlockByNumber: { number: hex(FIRST_BLOCK), hash: DEPLOYMENT.deploymentBlockHash,
      parentHash: `0x${"11".repeat(32)}`, timestamp: "0x1" },
    ...overrides,
  };
  return { calls, request: async (method, params) => { calls.push({ method, params }); return replies[method]; } };
}

test("backend verifies the pinned mainnet runtime and deployment block", async () => {
  const rpc = fixture();
  await verifyDeployment(rpc.request);
  assert.deepEqual(rpc.calls, [
    { method: "eth_chainId", params: [] },
    { method: "eth_getCode", params: [CONTRACT, "latest"] },
    { method: "eth_getBlockByNumber", params: [hex(FIRST_BLOCK), false] },
  ]);
});

for (const [name, overrides] of [
  ["wrong network", { eth_chainId: "0xa" }],
  ["missing runtime", { eth_getCode: "0x" }],
  ["different runtime", { eth_getCode: "0x6000" }],
  ["different deployment block", { eth_getBlockByNumber: { number: hex(FIRST_BLOCK),
    hash: `0x${"22".repeat(32)}`, parentHash: `0x${"11".repeat(32)}`, timestamp: "0x1" } }],
]) test(`backend rejects ${name} without a browser quorum`, async () => {
  await assert.rejects(verifyDeployment(fixture(overrides).request), /did not verify the reviewed deployment/);
});

test("backend verification fails when its configured endpoint is unavailable", async () => {
  await assert.rejects(verifyDeployment(async () => { throw new Error("unavailable"); }), /unavailable/);
});

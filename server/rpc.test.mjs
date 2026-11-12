import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeFunctionData, stringToHex, toFunctionSelector } from "viem";
import { EventIndex } from "./event-index.mjs";
import { Admission, UpstreamRpc, validateRpc } from "./rpc.mjs";
import { ABI, CONTRACT, FIRST_BLOCK, hex } from "./protocol.mjs";
import { createApi } from "./api.mjs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const ACCOUNT = "0x1111111111111111111111111111111111111111";
const CLIENT = "203.0.113.1";
const HASH = `0x${"11".repeat(32)}`;
const request = (method, params = []) => ({ jsonrpc: "2.0", id: 1, method, params });

test("RPC allowlist rejects broad access, batches, multicall, overrides, and expensive gas", () => {
  for (const body of [request("eth_getLogs", [{}]), request("debug_traceTransaction", [HASH]), request("eth_sendRawTransaction", ["0x00"]),
    [request("eth_chainId")], request("eth_getCode", [ACCOUNT, "latest"]),
    request("eth_call", [{ to: ACCOUNT, data: "0x12345678" }, "latest"]),
    request("eth_getBlockByNumber", ["0x1", true]), request("eth_getTransactionReceipt", ["not-a-hash"])]) {
    assert.throws(() => validateRpc(body));
  }
  const call = { to: CONTRACT, from: ACCOUNT, data: encodeFunctionData({ abi: ABI, functionName: "expire", args: [HASH] }) };
  assert.equal(validateRpc(request("eth_call", [call, "latest"])).params[0].gas, "0x7a120");
  assert.throws(() => validateRpc(request("eth_call", [call, "latest", {}])));
  assert.throws(() => validateRpc(request("eth_call", [{ ...call, gas: "0xffffffff" }, "latest"])));
  assert.throws(() => validateRpc(request("eth_call", [{ ...call, data: `${call.data}00` }, "latest"])));
  assert.throws(() => validateRpc(request("eth_call", [{ ...call, authorizationList: [] }, "latest"])));
  assert.equal(validateRpc(request("eth_getTransactionCount", [ACCOUNT, hex(FIRST_BLOCK)])).method, "eth_getTransactionCount");
});

test("RPC simulations permit intent creation and refunds but reject unused getters", () => {
  const create = { to: CONTRACT, from: ACCOUNT, value: "0x1", data: encodeFunctionData({ abi: ABI,
    functionName: "createIntent", args: [stringToHex("4".padEnd(95, "1")), 2n, 1n, 1n, 86400] }) };
  const refund = { to: CONTRACT, from: ACCOUNT, data: encodeFunctionData({ abi: ABI, functionName: "expire", args: [HASH] }) };
  for (const method of ["eth_call", "eth_estimateGas"]) {
    assert.equal(validateRpc(request(method, [create, "latest"])).method, method);
    assert.equal(validateRpc(request(method, [refund, "latest"])).method, method);
    assert.throws(() => validateRpc(request(method, [{ ...refund, from: undefined }, "latest"])));
    assert.throws(() => validateRpc(request(method, [{ ...refund, value: "0x1" }, "latest"])));
    for (const signature of ["intentCounter()", "BOND_BPS()", "AUCTION_SECONDS()", "MIN_SETTLEMENT_WINDOW_SECONDS()",
      "MAX_SETTLEMENT_WINDOW_SECONDS()", "PROGRAM_VKEY()", "SP1_VERIFIER()"]) {
      assert.throws(() => validateRpc(request(method, [{ to: CONTRACT, data: toFunctionSelector(signature) }, "latest"])),
        /Unsupported or malformed Chainjump call/);
    }
  }
});

test("identical concurrent and sequential live requests all reach the upstream", async () => {
  const index = new EventIndex(":memory:"); let calls = 0;
  const rpc = new UpstreamRpc({ urls: ["https://example.invalid/private-key"], index, fetchImpl: async (_, options) => {
    calls++; assert.equal(options.cache, "no-store"); assert.equal(options.redirect, "error");
    const body = JSON.parse(options.body);
    await new Promise((resolve) => setTimeout(resolve, 5));
    return Response.json({ jsonrpc: "2.0", id: body.id, result: null });
  } });
  try {
    assert.deepEqual(await Promise.all([rpc.request("eth_getTransactionReceipt", [HASH], { client: CLIENT }), rpc.request("eth_getTransactionReceipt", [HASH], { client: CLIENT })]), [null, null]);
    await rpc.request("eth_getTransactionReceipt", [HASH], { client: CLIENT });
    assert.equal(calls, 3);
  } finally { index.close(); }
});

test("daily budget counts failures and failover attempts; live and index allocations are separate", async () => {
  const index = new EventIndex(":memory:"); let calls = 0;
  const rpc = new UpstreamRpc({ urls: ["https://one.invalid", "https://two.invalid"], index, liveDailyLimit: 2, indexDailyLimit: 1,
    fetchImpl: async () => { calls++; throw new Error("secret endpoint information"); } });
  try {
    await assert.rejects(rpc.request("eth_blockNumber", [], { client: CLIENT }), (error) => !error.message.includes("secret"));
    assert.equal(calls, 2);
    await assert.rejects(rpc.request("eth_blockNumber", [], { client: CLIENT }), (error) => error.status === 429);
    assert.equal(calls, 2);
    await assert.rejects(rpc.request("eth_blockNumber", [], { scope: "index" }), (error) => error.status === 429);
    assert.equal(calls, 3);
  } finally { index.close(); }
});

test("the raised default live budget preserves usage and leaves the index budget at 100,000", async () => {
  const index = new EventIndex(":memory:");
  const day = new Date().toISOString().slice(0, 10);
  let calls = 0;
  const rpc = new UpstreamRpc({ urls: ["https://example.invalid"], index, fetchImpl: async (_, options) => {
    calls++;
    return Response.json({ jsonrpc: "2.0", id: JSON.parse(options.body).id, result: "0x1" });
  } });
  try {
    assert.equal(rpc.liveDailyLimit, 500000);
    assert.equal(rpc.indexDailyLimit, 100000);
    index.db.prepare("INSERT INTO rpc_budget VALUES (?, 'live', 20000)").run(day);
    await rpc.request("eth_blockNumber", [], { client: CLIENT });
    assert.equal(index.db.prepare("SELECT requests FROM rpc_budget WHERE day=? AND scope='live'").get(day).requests, 20001);
    index.db.prepare("UPDATE rpc_budget SET requests=499999 WHERE day=? AND scope='live'").run(day);
    await rpc.request("eth_blockNumber", [], { client: CLIENT });
    await assert.rejects(rpc.request("eth_blockNumber", [], { client: CLIENT }), (error) => error.status === 429);
    assert.equal(index.db.prepare("SELECT requests FROM rpc_budget WHERE day=? AND scope='live'").get(day).requests, 500000);
    index.db.prepare("INSERT INTO rpc_budget VALUES (?, 'index', 99999)").run(day);
    await rpc.request("eth_blockNumber", [], { scope: "index" });
    await assert.rejects(rpc.request("eth_blockNumber", [], { scope: "index" }), (error) => error.status === 429);
    assert.equal(calls, 3); // Exhausted budgets never reach the upstream.
  } finally { index.close(); }
});

test("daily request budgets survive process/database restarts", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "chainjump-budget-test-"));
  const file = path.join(directory, "history.sqlite");
  let index = new EventIndex(file);
  try {
    assert.equal(index.spendRequest("live", 1), true);
    index.close(); index = new EventIndex(file);
    assert.equal(index.spendRequest("live", 1), false);
    assert.equal(index.spendRequest("index", 1), true);
  } finally { index.close(); await rm(directory, { recursive: true }); }
});

test("upstream error messages and credentials are never reflected, but revert data is retained", async () => {
  const index = new EventIndex(":memory:");
  const rpc = new UpstreamRpc({ urls: ["https://example.invalid/private-key"], index, fetchImpl: async (_, options) =>
    Response.json({ jsonrpc: "2.0", id: JSON.parse(options.body).id, error: { code: 3, message: "secret-key", data: "0x12345678" } }) });
  try {
    await assert.rejects(rpc.request("eth_call", [], { client: CLIENT }), (error) => error.message === "Contract execution reverted." && error.data === "0x12345678");
  } finally { index.close(); }
});

test("admission enforces per-client, global, and concurrent bounds", () => {
  let now = 0;
  const admission = new Admission({ perMinute: 2, globalPerMinute: 3, perClientConcurrent: 1, now: () => now });
  const release = admission.admit("a");
  assert.throws(() => admission.admit("a")); release();
  admission.admit("a")(); assert.throws(() => admission.admit("a"));
  admission.admit("b")(); assert.throws(() => admission.admit("c"));
  now = 60000; admission.admit("a")();
});

test("health defaults to paused and cannot enable new swaps with an unhealthy index", async () => {
  for (const enabled of [undefined, true]) {
    let fresh = true;
    const index = { state: () => ({ initialized: true, caughtUp: fresh, stale: false,
      indexedAt: Date.now(), blockTimestamp: Math.floor(Date.now() / 1000), blockNumber: FIRST_BLOCK }) };
    const server = createApi({ index, rpc: {}, swapsEnabled: enabled });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const url = `http://127.0.0.1:${server.address().port}/api/health`;
    try {
      const response = await fetch(url);
      assert.equal(response.status, 200);
      assert.equal((await response.json()).swapsEnabled, enabled === true);
      fresh = false;
      const stale = await fetch(url);
      assert.equal(stale.status, 503);
      assert.equal((await stale.json()).swapsEnabled, false);
    } finally { await new Promise((resolve) => server.close(resolve)); }
  }
});

test("HTTP gateway rejects unsafe requests and never uses RPC for history", async () => {
  let calls = 0;
  const rpc = { request: async () => { calls++; return "0x1"; } };
  const index = { state: () => ({ blockNumber: FIRST_BLOCK }), history: (user) => ({ user, swaps: [] }) };
  const server = createApi({ index, rpc });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (body, headers = {}) => fetch(`${base}/api/rpc`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  try {
    const history = await fetch(`${base}/api/history?user=${ACCOUNT}`);
    assert.equal(history.status, 200); assert.equal(history.headers.get("cache-control"), "no-store"); assert.equal(calls, 0);
    assert.equal((await post(request("eth_getLogs", [{}]))).status, 403);
    assert.equal((await post([request("eth_chainId")])).status, 400);
    assert.equal((await post(request("eth_chainId"), { origin: "https://evil.invalid" })).status, 403);
    assert.equal((await post({ padding: "x".repeat(17000) })).status, 413);
    assert.equal((await post(request("eth_call", [{ to: CONTRACT, data: toFunctionSelector("BOND_BPS()") }, "latest"]))).status, 400);
    assert.equal(calls, 0);
    const results = await Promise.all([post(request("eth_chainId")), post(request("eth_chainId"))]);
    assert.equal(calls, 2); assert.ok(results.every((response) => response.status === 200 && response.headers.get("cache-control") === "no-store"));
    const { default: site } = await import("../site.json", { with: { type: "json" } });
    assert.equal((await post(request("eth_chainId"), { origin: `http://${site.onionHostname}` })).status, 200);
    assert.equal((await post(request("eth_chainId"), { origin: `http://fake.${site.onionHostname}` })).status, 403);
    assert.equal((await fetch(`${base}/api/history?user=${ACCOUNT}&limit=10000`)).status, 400);
  } finally { await new Promise((resolve) => server.close(resolve)); }
});

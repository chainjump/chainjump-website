import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { encodeFunctionData } from "viem";
import { EventIndex } from "./event-index.mjs";
import { Admission, UpstreamRpc } from "./rpc.mjs";
import { createApi } from "./api.mjs";
import { ABI, CONTRACT } from "./protocol.mjs";

const CLIENT = "203.0.113.1";
const OTHER = "203.0.113.2";
const ACCOUNT = "0x1111111111111111111111111111111111111111";
const HASH = `0x${"11".repeat(32)}`;

test("client budgets survive restarts, reset at UTC midnight, and store only daily identifiers", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "chainjump-client-budget-"));
  const filename = path.join(directory, "index.sqlite");
  let now = Date.UTC(2026, 8, 15, 23, 59, 59);
  let index = new EventIndex(filename, { now: () => now });
  const spend = (client) => index.spendRequest("live", 3, { client, clientLimit: 1 });
  try {
    assert.equal(spend(CLIENT), true);
    const identifier = index.db.prepare("SELECT client FROM rpc_client_budget").get().client;
    assert.match(identifier, /^[a-f0-9]{64}$/);
    assert.notEqual(identifier, CLIENT);
    index.close(); index = new EventIndex(filename, { now: () => now });
    assert.equal(spend(CLIENT), false);
    assert.equal(spend(OTHER), true);
    assert.equal(index.db.prepare("SELECT requests FROM rpc_budget WHERE scope='live'").get().requests, 2);
    assert.equal(index.spendRequest("index", 10), true);
    assert.equal(index.db.prepare("SELECT sum(requests) AS total FROM rpc_client_budget").get().total, 2);
    now += 1000;
    assert.equal(spend(CLIENT), true);
    assert.equal(index.db.prepare("SELECT count(*) AS total FROM rpc_client_budget").get().total, 1);
    assert.notEqual(index.db.prepare("SELECT client FROM rpc_client_budget").get().client, identifier);
  } finally { index.close(); await rm(directory, { recursive: true }); }
});

test("global exhaustion does not charge a new client and both counters advance atomically", () => {
  const index = new EventIndex(":memory:");
  try {
    assert.equal(index.spendRequest("live", 1, { client: CLIENT, clientLimit: 10 }), true);
    assert.equal(index.spendRequest("live", 1, { client: OTHER, clientLimit: 10 }), false);
    assert.equal(index.db.prepare("SELECT count(*) AS total FROM rpc_client_budget").get().total, 1);
    index.db.exec("CREATE TRIGGER fail_budget BEFORE INSERT ON rpc_budget BEGIN SELECT RAISE(ABORT, 'test write failure'); END;");
    assert.throws(() => index.spendRequest("live", 2, { client: CLIENT, clientLimit: 10 }));
    assert.equal(index.db.prepare("SELECT requests FROM rpc_client_budget").get().requests, 1);
    assert.equal(index.db.prepare("SELECT requests FROM rpc_budget").get().requests, 1);
  } finally { index.close(); }
});

test("failed attempts and failover use the client budget before any upstream access", async () => {
  const index = new EventIndex(":memory:");
  let calls = 0;
  const rpc = new UpstreamRpc({ index, urls: ["https://one.invalid", "https://two.invalid"], clientDailyLimit: 2,
    fetchImpl: async () => { calls++; throw new Error("upstream unavailable"); } });
  try {
    await assert.rejects(rpc.request("eth_blockNumber", []));
    assert.equal(calls, 0); // Missing caller identity fails closed.
    await assert.rejects(rpc.request("eth_blockNumber", [], { client: CLIENT }));
    assert.equal(calls, 2);
    await assert.rejects(rpc.request("eth_blockNumber", [], { client: CLIENT }), (error) => error.status === 429 && error.retryAt > Date.now());
    assert.equal(calls, 2);
    await assert.rejects(rpc.request("eth_blockNumber", [], { client: OTHER }));
    assert.equal(calls, 4);
    await assert.rejects(rpc.request("eth_blockNumber", [], { scope: "index" }));
    assert.equal(calls, 6);
    assert.equal(index.db.prepare("SELECT sum(requests) AS total FROM rpc_client_budget").get().total, 4);
    assert.equal(new UpstreamRpc({ index, urls: ["https://one.invalid"] }).clientDailyLimit, 10000);
  } finally { index.close(); }
});

test("concurrent requests cannot overdraw a client's daily allowance", async () => {
  const index = new EventIndex(":memory:");
  let finish;
  const pending = new Promise((resolve) => { finish = resolve; });
  let calls = 0;
  const rpc = new UpstreamRpc({ index, urls: ["https://one.invalid"], clientDailyLimit: 1,
    fetchImpl: async (_, options) => { calls++; await pending; return Response.json({ jsonrpc: "2.0", id: JSON.parse(options.body).id, result: null }); } });
  try {
    const first = rpc.request("eth_blockNumber", [], { client: CLIENT });
    await assert.rejects(rpc.request("eth_blockNumber", [], { client: CLIENT }), (error) => error.status === 429);
    assert.equal(calls, 1);
    finish(); await first;
  } finally { finish(); index.close(); }
});

test("HTTP admission counts simulations once and daily rejection leaves history available", async () => {
  const index = new EventIndex(":memory:");
  index.history = (user) => ({ user, swaps: [] });
  let calls = 0;
  const rpc = new UpstreamRpc({ index, urls: ["https://one.invalid"], clientDailyLimit: 2,
    fetchImpl: async (_, options) => { calls++; return Response.json({ jsonrpc: "2.0", id: JSON.parse(options.body).id, result: "0x" }); } });
  const server = createApi({ index, rpc, admission: new Admission({ perMinute: 3, perClientConcurrent: 1 }) });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (method, params = [], client = CLIENT) => fetch(`${base}/api/rpc`, { method: "POST",
    headers: { "content-type": "application/json", "x-chainjump-client-ip": client },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  try {
    assert.equal((await post("eth_call", [{ to: CONTRACT, from: ACCOUNT,
      data: encodeFunctionData({ abi: ABI, functionName: "expire", args: [HASH] }) }, "latest"])).status, 200);
    assert.equal((await post("eth_chainId")).status, 200);
    const denied = await post("eth_chainId");
    assert.equal(denied.status, 429);
    const seconds = Number(denied.headers.get("retry-after"));
    const remaining = Math.ceil(((Math.floor(Date.now() / 86400000) + 1) * 86400000 - Date.now()) / 1000);
    assert.ok(Math.abs(seconds - remaining) <= 1);
    assert.equal(calls, 2);
    assert.equal((await fetch(`${base}/api/history?user=${ACCOUNT}`, { headers: { "x-chainjump-client-ip": CLIENT } })).status, 200);
    assert.equal((await post("eth_chainId", [], OTHER)).status, 200);
    assert.equal(calls, 3);
  } finally { await new Promise((resolve) => server.close(resolve)); index.close(); }
});

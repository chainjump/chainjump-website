import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { encodeAbiParameters, encodeEventTopics, stringToHex, toHex } from "viem";
import { EventIndex, syncIndex } from "./event-index.mjs";
import { ABI, CONTRACT, hex } from "./protocol.mjs";

const USER = "0x1111111111111111111111111111111111111111";
const OTHER = "0x2222222222222222222222222222222222222222";
const hash = (n) => toHex(BigInt(n), { size: 32 });

export function chainFixture() {
  const chain = { head: 110, finalized: 100, forkAt: Infinity, fork: 0, logs: [], calls: [], maxRange: Infinity };
  chain.hash = (n) => hash(n + (n >= chain.forkAt ? chain.fork * 10000 : 0));
  chain.header = (n) => ({ number: hex(n), hash: chain.hash(n), parentHash: chain.hash(n - 1), timestamp: hex(n * 12) });
  chain.event = (name, n, id = 1, user = USER, logIndex = 0) => {
    const args = { swapId: hash(id), user, recipientAddress: stringToHex("4".repeat(95)), ethPrincipal: 1000000000000000n,
      minXmrAmount: 2n, minPaymentHeight: 3n, randomxDifficulty: 4n, auctionEndTimestamp: BigInt(n * 12 + 61),
      deadlineTimestamp: BigInt(n * 12 + 61 + 3600), bestSolver: OTHER, bidXmrAmount: 5n, txid: hash(999) };
    const abi = ABI.find((item) => item.type === "event" && item.name === name);
    const dataInputs = abi.inputs.filter((input) => !input.indexed);
    return { address: CONTRACT, blockNumber: hex(n), blockHash: chain.hash(n), logIndex: hex(logIndex),
      transactionHash: hash(n * 100 + id), removed: false,
      topics: encodeEventTopics({ abi: ABI, eventName: name, args }),
      data: encodeAbiParameters(dataInputs, dataInputs.map((input) => args[input.name])) };
  };
  chain.request = async (method, params) => {
    chain.calls.push({ method, params });
    if (method === "eth_getBlockByNumber") {
      const number = params[0] === "latest" ? chain.head : params[0] === "finalized" ? chain.finalized : Number(BigInt(params[0]));
      return chain.header(number);
    }
    if (method === "eth_getLogs") {
      const from = Number(BigInt(params[0].fromBlock)), to = Number(BigInt(params[0].toBlock));
      if (to - from + 1 > chain.maxRange) throw new Error("range limit");
      return chain.logs.filter((log) => Number(BigInt(log.blockNumber)) >= from && Number(BigInt(log.blockNumber)) <= to);
    }
    throw new Error("Unexpected fixture RPC");
  };
  return chain;
}

test("complete index serves paginated wallet history without making any RPC calls", async () => {
  const c = chainFixture();
  c.logs = [c.event("IntentCreated", 101, 1), c.event("BestBidChanged", 102, 1), c.event("SwapSettled", 103, 1),
    c.event("IntentCreated", 104, 2), c.event("SwapExpired", 105, 2), c.event("IntentCreated", 106, 3, OTHER)];
  const index = new EventIndex(":memory:", { firstBlock: 100, now: () => c.head * 12000 });
  try {
    await syncIndex(index, c.request, { now: () => c.head * 12000 });
    const calls = c.calls.length;
    const first = index.history(USER, { limit: 1 });
    assert.equal(first.swaps[0].swapId, hash(2));
    assert.deepEqual(first.swaps[0].events.map((event) => event.kind), ["created", "expired"]);
    const second = index.history(USER, { limit: 1, cursor: first.nextCursor });
    assert.deepEqual(second.swaps[0].events.map((event) => event.kind), ["created", "bid", "settled"]);
    assert.equal(second.nextCursor, null);
    assert.equal(index.history("0x3333333333333333333333333333333333333333").swaps.length, 0);
    assert.equal(c.calls.length, calls);
    assert.equal(first.stale, false);
  } finally { index.close(); }
});

test("restart resumes the saved cursor and advances the timestamp on empty blocks", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "chainjump-index-test-"));
  const file = path.join(directory, "history.sqlite");
  const c = chainFixture(); c.logs = [c.event("IntentCreated", 101)];
  let index = new EventIndex(file, { firstBlock: 100 });
  try {
    await syncIndex(index, c.request);
    index.close(); index = new EventIndex(file, { firstBlock: 100 });
    c.calls = []; c.head = 112;
    await syncIndex(index, c.request);
    assert.equal(index.state().blockTimestamp, 112 * 12);
    assert.equal(index.history(USER).swaps.length, 1);
    assert.equal(c.calls.find((call) => call.method === "eth_getLogs").params[0].fromBlock, hex(111));
    c.calls = []; await syncIndex(index, c.request);
    assert.equal(c.calls.filter((call) => call.method === "eth_getLogs").length, 0);
  } finally { index.close(); await rm(directory, { recursive: true }); }
});

test("shallow and deeper unfinalized reorgs remove orphaned creations and terminal events", async () => {
  const c = chainFixture(); c.head = 105;
  c.logs = [c.event("IntentCreated", 101)];
  const index = new EventIndex(":memory:", { firstBlock: 100 });
  try {
    await syncIndex(index, c.request);
    c.head = 110; c.logs.push(c.event("SwapExpired", 108), c.event("IntentCreated", 109, 2));
    await syncIndex(index, c.request);
    assert.equal(index.history(USER).swaps.length, 2);
    c.forkAt = 107; c.fork = 1; c.logs = [c.logs[0], c.event("BestBidChanged", 108)];
    await syncIndex(index, c.request);
    assert.equal(index.history(USER).swaps.length, 1);
    assert.deepEqual(index.history(USER).swaps[0].events.map((event) => event.kind), ["created", "bid"]);
    c.forkAt = 103; c.fork = 2; c.logs = [c.logs[0], c.event("SwapSettled", 104)];
    await syncIndex(index, c.request);
    assert.deepEqual(index.history(USER).swaps[0].events.map((event) => event.kind), ["created", "settled"]);
  } finally { index.close(); }
});

test("failed refresh marks stored data stale without advancing its cursor", async () => {
  const c = chainFixture(); c.logs = [c.event("IntentCreated", 101)];
  const index = new EventIndex(":memory:", { firstBlock: 100 });
  try {
    await syncIndex(index, c.request); c.head = 112;
    await assert.rejects(syncIndex(index, async (method, params) => {
      if (method === "eth_getLogs") throw Object.assign(new Error("budget exceeded"), { status: 429 });
      return c.request(method, params);
    }));
    assert.equal(index.state().blockNumber, 110);
    assert.equal(index.history(USER).stale, true);
    await syncIndex(index, c.request);
    assert.equal(index.state().blockNumber, 112);
  } finally { index.close(); }
});

test("range limits adapt and interrupted initial backfills are not advertised as complete", async () => {
  const c = chainFixture(); c.maxRange = 3; c.logs = [c.event("IntentCreated", 101)];
  const index = new EventIndex(":memory:", { firstBlock: 100 });
  try {
    await syncIndex(index, c.request, { chunkSize: 10, maximumChunks: 1 });
    assert.throws(() => index.history(USER), /synchronizing/);
    await syncIndex(index, c.request, { chunkSize: 10 });
    assert.equal(index.state().blockNumber, 110);
    assert.equal(index.history(USER).swaps.length, 1);
  } finally { index.close(); }
});

test("inconsistent log hashes and head changes fail closed", async () => {
  const c = chainFixture(); c.logs = [{ ...c.event("IntentCreated", 101), blockHash: hash(999) }];
  const index = new EventIndex(":memory:", { firstBlock: 100 });
  try {
    await assert.rejects(syncIndex(index, c.request), /Inconsistent/);
    assert.equal(index.state(), null);
    c.logs = [c.event("IntentCreated", 101)];
    await assert.rejects(syncIndex(index, async (method, params) => {
      const result = await c.request(method, params);
      if (method === "eth_getLogs") { c.forkAt = 105; c.fork = 1; }
      return result;
    }), /reorganized/);
    assert.equal(index.state(), null);
  } finally { index.close(); }
});

test("pagination rejects snapshots changed by a new head", async () => {
  const c = chainFixture(); c.logs = [c.event("IntentCreated", 101, 1), c.event("IntentCreated", 102, 2)];
  const index = new EventIndex(":memory:", { firstBlock: 100 });
  try {
    await syncIndex(index, c.request);
    const cursor = index.history(USER, { limit: 1 }).nextCursor;
    c.head++; await syncIndex(index, c.request);
    assert.throws(() => index.history(USER, { cursor }), (error) => error.status === 409);
  } finally { index.close(); }
});

test("a changed finalized checkpoint or regressed RPC head is never silently accepted", async () => {
  const c = chainFixture(); c.finalized = 105; c.logs = [c.event("IntentCreated", 101)];
  const index = new EventIndex(":memory:", { firstBlock: 100 });
  try {
    await syncIndex(index, c.request);
    c.head = 104; c.finalized = 100;
    await assert.rejects(syncIndex(index, c.request), /behind.*finalized/);
    assert.equal(index.state().blockNumber, 110);
    c.head = 110; c.finalized = 105; c.forkAt = 104; c.fork = 1;
    await assert.rejects(syncIndex(index, c.request), /finalized history changed/);
    assert.equal(index.history(USER).stale, true);
  } finally { index.close(); }
});

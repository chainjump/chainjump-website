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
  const chain = { head: 110, forkAt: Infinity, fork: 0, logs: [], calls: [], maxRange: Infinity };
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
      const number = params[0] === "latest" ? chain.head : Number(BigInt(params[0]));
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

test("3-second polling uses six RPC calls per 12-second block: three for a new tip and one per idle check", async () => {
  const c = chainFixture();
  let now = 1_000;
  const index = new EventIndex(":memory:", { firstBlock: 100 });
  try {
    await syncIndex(index, c.request, { now: () => now });
    for (let i = 0; i < 5; i++) {
      c.head++; c.calls = []; now += 3_000;
      // Both an empty block and an event in the new tip take exactly three reads.
      if (i === 0) c.logs.push(c.event("IntentCreated", c.head));
      await syncIndex(index, c.request, { now: () => now });
      assert.deepEqual(c.calls, [
        { method: "eth_getBlockByNumber", params: ["latest", false] },
        { method: "eth_getLogs", params: [{ address: CONTRACT, fromBlock: hex(c.head), toBlock: hex(c.head) }] },
        { method: "eth_getBlockByNumber", params: [hex(c.head), false] },
      ]);
      assert.equal(index.state().stableBlockNumber, c.head - 1);
      assert.equal(index.state().blockTimestamp, c.head * 12);
      assert.equal(index.db.prepare("SELECT COUNT(*) AS count FROM headers").get().count, 1);
      let cycleCalls = c.calls.length;
      for (let idle = 0; idle < 3; idle++) {
        c.calls = []; now += 3_000;
        await syncIndex(index, c.request, { now: () => now });
        assert.deepEqual(c.calls, [{ method: "eth_getBlockByNumber", params: ["latest", false] }]);
        cycleCalls += c.calls.length;
        assert.equal(index.state().indexedAt, now);
        assert.equal(index.state().stale, false);
      }
      assert.equal(cycleCalls, 6);
    }
    assert.equal(Object.hasOwn(index.history(USER), "finalizedBlockNumber"), false);
  } finally { index.close(); }
});

for (const eventName of ["IntentCreated", "BestBidChanged", "SwapSettled", "SwapExpired"]) {
  for (const advance of [0, 1, 5]) test(`removes a replaced tip ${eventName} when the next poll advances ${advance} blocks`, async () => {
    const c = chainFixture();
    const created = c.event("IntentCreated", 101);
    c.logs = [created, c.event(eventName, 110, eventName === "IntentCreated" ? 2 : 1)];
    const index = new EventIndex(":memory:", { firstBlock: 100 });
    try {
      await syncIndex(index, c.request);
      const oldHash = index.state().blockHash;
      c.forkAt = 110; c.fork = 1; c.logs = [created]; c.head += advance; c.calls = [];
      await syncIndex(index, c.request);
      assert.equal(index.history(USER).swaps.length, 1);
      assert.deepEqual(index.history(USER).swaps[0].events.map(event => event.kind), ["created"]);
      assert.equal(index.state().blockNumber, c.head);
      assert.notEqual(index.state().blockHash, oldHash);
      assert.equal(index.state().blockHash, c.hash(c.head));
      assert.equal(index.state().stale, false);
      assert.equal(c.calls.find(call => call.method === "eth_getLogs").params[0].fromBlock, hex(110));
    } finally { index.close(); }
  });
}

test("a tip replacement replays new events and invalidates same-height pagination", async () => {
  const c = chainFixture();
  const created = c.event("IntentCreated", 101);
  c.logs = [created, c.event("IntentCreated", 110, 2)];
  const index = new EventIndex(":memory:", { firstBlock: 100 });
  try {
    await syncIndex(index, c.request);
    const cursor = index.history(USER, { limit: 1 }).nextCursor;
    c.forkAt = 110; c.fork = 1; c.logs = [created, c.event("BestBidChanged", 110)];
    await syncIndex(index, c.request);
    assert.throws(() => index.history(USER, { cursor }), error => error.status === 409);
    assert.equal(index.history(USER).swaps.length, 1);
    assert.deepEqual(index.history(USER).swaps[0].events.map((event) => event.kind), ["created", "bid"]);
    assert.equal(index.history(USER).swaps[0].events[1].timestamp, 110 * 12);
    // Another replacement of the same still-unconfirmed tip is supported too.
    c.fork = 2; c.logs = [created, c.event("SwapSettled", 110)];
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

test("a tip reorg during log retrieval discards the range and recovers on the next poll", async () => {
  const c = chainFixture();
  const created = c.event("IntentCreated", 101);
  c.logs = [created];
  const index = new EventIndex(":memory:", { firstBlock: 100 });
  try {
    await syncIndex(index, c.request);
    c.head++; c.logs.push(c.event("SwapExpired", 111));
    await assert.rejects(syncIndex(index, async (method, params) => {
      const result = await c.request(method, params);
      if (method === "eth_getLogs") { c.forkAt = 111; c.fork = 1; c.logs = [created]; }
      return result;
    }), /reorganized/);
    assert.equal(index.state().blockNumber, 110);
    assert.equal(index.state().stableBlockNumber, 110);
    assert.equal(index.state().stale, true);
    assert.deepEqual(index.history(USER).swaps[0].events.map(event => event.kind), ["created"]);
    c.calls = [];
    await syncIndex(index, c.request);
    assert.equal(c.calls.length, 3);
    assert.equal(index.state().blockHash, c.hash(111));
    assert.equal(index.state().stale, false);
  } finally { index.close(); }
});

test("chunked catch-up replaces only the old tip and preserves event timestamps", async () => {
  const c = chainFixture();
  const created = c.event("IntentCreated", 101);
  c.logs = [created, c.event("SwapExpired", 110)];
  const index = new EventIndex(":memory:", { firstBlock: 100 });
  try {
    await syncIndex(index, c.request);
    c.forkAt = 110; c.fork = 1; c.head = 116; c.maxRange = 2;
    c.logs = [created, c.event("BestBidChanged", 110), c.event("SwapSettled", 113), c.event("IntentCreated", 116, 2)];
    await syncIndex(index, c.request, { chunkSize: 8, maximumChunks: 1 });
    assert.equal(index.state().blockNumber, 111);
    assert.equal(index.state().stableBlockNumber, 111);
    assert.equal(index.history(USER).stale, true);
    await syncIndex(index, c.request, { chunkSize: 2 });
    assert.equal(index.state().blockNumber, 116);
    assert.equal(index.state().stableBlockNumber, 115);
    assert.equal(index.state().stale, false);
    const history = index.history(USER);
    assert.equal(history.swaps.length, 2);
    assert.deepEqual(history.swaps[1].events.map(event => [event.kind, event.timestamp]), [
      ["created", 101 * 12], ["bid", 110 * 12], ["settled", 113 * 12],
    ]);
    assert.equal(index.db.prepare("SELECT COUNT(*) AS count FROM headers").get().count, 1);
  } finally { index.close(); }
});

test("a provider returning a checkpoint from a different branch cannot rewrite events", async () => {
  const c = chainFixture(); c.logs = [c.event("IntentCreated", 101)];
  const index = new EventIndex(":memory:", { firstBlock: 100 });
  try {
    await syncIndex(index, c.request);
    c.head++; c.forkAt = 110; c.fork = 1;
    await assert.rejects(syncIndex(index, async (method, params) => {
      const result = await c.request(method, params);
      return method === "eth_getBlockByNumber" && params[0] === hex(110) ? { ...result, hash: hash(110) } : result;
    }), /checkpoint does not match/);
    assert.equal(index.state().blockHash, hash(110));
    assert.equal(index.history(USER).stale, true);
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

test("a regressed RPC head never rolls back the saved index", async () => {
  const c = chainFixture(); c.logs = [c.event("IntentCreated", 101)];
  const now = () => c.head * 12000;
  const index = new EventIndex(":memory:", { firstBlock: 100, now });
  try {
    await syncIndex(index, c.request, { now });
    c.head = 109;
    await assert.rejects(syncIndex(index, c.request), /regressed/);
    assert.equal(index.state().blockNumber, 110);
    assert.equal(index.history(USER).stale, true);
    c.head = 110;
    await syncIndex(index, c.request, { now });
    assert.equal(index.history(USER).stale, false);
  } finally { index.close(); }
});

for (const advance of [0, 1, 5]) test(`a deeper reorg fails closed after ${advance} successor blocks`, async () => {
  const c = chainFixture(); c.logs = [c.event("IntentCreated", 101), c.event("SwapExpired", 110)];
  const index = new EventIndex(":memory:", { firstBlock: 100 });
  try {
    await syncIndex(index, c.request);
    const savedEvents = index.db.prepare("SELECT * FROM events ORDER BY block_number, log_index").all();
    c.head += advance; c.forkAt = 109; c.fork = 1;
    await assert.rejects(syncIndex(index, c.request), /exceeds.*one-block/);
    assert.equal(index.state().blockNumber, 110);
    assert.deepEqual(index.db.prepare("SELECT * FROM events ORDER BY block_number, log_index").all(), savedEvents);
    assert.equal(index.history(USER).stale, true);
  } finally { index.close(); }
});

test("failed tip replay retains the old events as stale until atomic replacement succeeds", async () => {
  const c = chainFixture();
  const created = c.event("IntentCreated", 101);
  c.logs = [created, c.event("SwapExpired", 110)];
  const now = () => c.head * 12000;
  const index = new EventIndex(":memory:", { firstBlock: 100, now });
  try {
    await syncIndex(index, c.request, { now });
    c.forkAt = 110; c.fork = 1; c.logs = [created];
    await assert.rejects(syncIndex(index, async (method, params) => {
      if (method === "eth_getLogs") throw Object.assign(new Error("budget exceeded"), { status: 429 });
      return c.request(method, params);
    }));
    assert.equal(index.state().blockHash, hash(110));
    assert.equal(index.history(USER).stale, true);
    assert.deepEqual(index.history(USER).swaps[0].events.map(event => event.kind), ["created", "expired"]);
    await syncIndex(index, c.request, { now });
    assert.equal(index.state().blockHash, c.hash(110));
    assert.equal(index.history(USER).stale, false);
    assert.deepEqual(index.history(USER).swaps[0].events.map(event => event.kind), ["created"]);
  } finally { index.close(); }
});

test("a successor observed before a failed scan makes the saved tip stable", async () => {
  const c = chainFixture(); c.logs = [c.event("IntentCreated", 101)];
  const index = new EventIndex(":memory:", { firstBlock: 100 });
  try {
    await syncIndex(index, c.request); c.head++;
    await assert.rejects(syncIndex(index, async (method, params) => {
      if (method === "eth_getLogs") throw Object.assign(new Error("budget exceeded"), { status: 429 });
      return c.request(method, params);
    }));
    assert.equal(index.state().blockNumber, 110);
    assert.equal(index.state().stableBlockNumber, 110);
    c.head = 110;
    await assert.rejects(syncIndex(index, c.request), /regressed/);
    c.head = 111; c.forkAt = 110; c.fork = 1;
    await assert.rejects(syncIndex(index, c.request), /exceeds.*one-block/);
    assert.equal(index.history(USER).stale, true);
  } finally { index.close(); }
});

test("an interrupted backfill checkpoint below the observed head is already stable", async () => {
  const c = chainFixture(); c.logs = [c.event("IntentCreated", 101)];
  const index = new EventIndex(":memory:", { firstBlock: 100 });
  try {
    await syncIndex(index, c.request, { chunkSize: 3, maximumChunks: 1 });
    assert.equal(index.state().blockNumber, 102);
    assert.equal(index.state().stableBlockNumber, 102);
    c.forkAt = 102; c.fork = 1;
    await assert.rejects(syncIndex(index, c.request), /exceeds.*one-block/);
    assert.equal(index.state().blockNumber, 102);
    assert.throws(() => index.history(USER), /synchronizing/);
  } finally { index.close(); }
});

test("existing checkpoints upgrade on restart without rescanning events or resetting budgets", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "chainjump-index-upgrade-"));
  const file = path.join(directory, "history.sqlite");
  const c = chainFixture(); c.logs = [c.event("IntentCreated", 101)];
  let index = new EventIndex(file, { firstBlock: 100 });
  try {
    await syncIndex(index, c.request);
    const { stableBlockNumber, ...oldState } = index.state();
    index.setMeta("state", { ...oldState, finalizedBlockNumber: 100, finalizedBlockHash: hash(100) });
    for (const number of [100, 101, 109]) index.db.prepare("INSERT INTO headers VALUES (?, ?, ?, ?)").run(number, hash(number), hash(number - 1), number * 12);
    assert.ok(index.spendRequest("index", 100000));
    assert.ok(index.spendRequest("live", 500000));
    const events = index.db.prepare("SELECT * FROM events").all();
    const budgets = index.db.prepare("SELECT * FROM rpc_budget ORDER BY scope").all();
    index.close(); index = new EventIndex(file, { firstBlock: 100 });
    c.calls = [];
    await syncIndex(index, c.request);
    assert.equal(c.calls.length, 1);
    assert.equal(index.state().stableBlockNumber, stableBlockNumber);
    assert.equal(Object.hasOwn(index.state(), "finalizedBlockNumber"), false);
    assert.equal(Object.hasOwn(index.state(), "finalizedBlockHash"), false);
    assert.deepEqual(index.db.prepare("SELECT number FROM headers").all().map(row => row.number), [110]);
    assert.deepEqual(index.db.prepare("SELECT * FROM events").all(), events);
    assert.deepEqual(index.db.prepare("SELECT * FROM rpc_budget ORDER BY scope").all(), budgets);
    c.head = 111; c.calls = [];
    await syncIndex(index, c.request);
    assert.equal(c.calls.length, 3);
    assert.equal(index.history(USER).swaps.length, 1);
  } finally { index.close(); await rm(directory, { recursive: true }); }
});

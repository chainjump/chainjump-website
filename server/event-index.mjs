import { DatabaseSync } from "node:sqlite";
import { createHmac, randomBytes } from "node:crypto";
import { decodeEventLog, hexToString, keccak256 } from "viem";
import { ABI, CONTRACT, DEPLOYMENT, FIRST_BLOCK, blockHeader, hex, isHash, json } from "./protocol.mjs";

export class EventIndex {
  constructor(filename, { firstBlock = FIRST_BLOCK, contract = CONTRACT, now = Date.now } = {}) {
    this.db = new DatabaseSync(filename);
    this.firstBlock = firstBlock;
    this.contract = contract.toLowerCase();
    this.now = now;
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS headers (number INTEGER PRIMARY KEY, hash TEXT NOT NULL, parent_hash TEXT NOT NULL, timestamp INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS events (
        block_number INTEGER NOT NULL, log_index INTEGER NOT NULL, block_hash TEXT NOT NULL,
        tx_hash TEXT NOT NULL, swap_id TEXT NOT NULL, kind TEXT NOT NULL, user TEXT, payload TEXT NOT NULL,
        PRIMARY KEY(block_number, log_index));
      CREATE INDEX IF NOT EXISTS events_by_swap ON events(swap_id, block_number, log_index);
      CREATE INDEX IF NOT EXISTS creations_by_user ON events(user, block_number DESC, log_index DESC) WHERE kind='created';
      CREATE TABLE IF NOT EXISTS rpc_budget (day TEXT NOT NULL, scope TEXT NOT NULL, requests INTEGER NOT NULL, PRIMARY KEY(day, scope));
      CREATE TABLE IF NOT EXISTS rpc_client_budget (day TEXT NOT NULL, client TEXT NOT NULL, requests INTEGER NOT NULL, PRIMARY KEY(day, client));`);
    const binding = { chainId: 1, contract: this.contract, firstBlock, runtimeCodeHash: DEPLOYMENT.runtimeCodeHash, version: 1 };
    if (this.getMeta("binding") && json(this.getMeta("binding")) !== json(binding)) {
      this.db.close();
      throw new Error("Index belongs to another deployment or schema; use a separate database.");
    }
    this.setMeta("binding", binding);
  }

  getMeta(key) {
    const row = this.db.prepare("SELECT value FROM meta WHERE key=?").get(key);
    return row ? JSON.parse(row.value) : null;
  }

  setMeta(key, value) {
    this.db.prepare("INSERT INTO meta VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(key, json(value));
  }

  spendRequest(scope, limit, { client, clientLimit } = {}) {
    const day = new Date(this.now()).toISOString().slice(0, 10);
    return this.transaction(() => {
      if ((this.db.prepare("SELECT requests FROM rpc_budget WHERE day=? AND scope=?").get(day, scope)?.requests ?? 0) >= limit) return false;
      if (client !== undefined) {
        if (scope !== "live" || !Number.isSafeInteger(clientLimit) || clientLimit < 1) throw new Error("Invalid client budget.");
        // Persist only daily keyed identifiers and counts, never IPs or wallet queries.
        // Keeping this key in SQLite preserves allowances across service restarts.
        let key = this.getMeta("rpcClientBudgetKey");
        if (key?.day !== day) {
          key = { day, secret: randomBytes(32).toString("hex") };
          this.setMeta("rpcClientBudgetKey", key);
        }
        const identifier = createHmac("sha256", key.secret).update(client).digest("hex");
        if ((this.db.prepare("SELECT requests FROM rpc_client_budget WHERE day=? AND client=?").get(day, identifier)?.requests ?? 0) >= clientLimit) return false;
        this.db.prepare(`INSERT INTO rpc_client_budget VALUES (?, ?, 1)
          ON CONFLICT(day, client) DO UPDATE SET requests=requests+1`).run(day, identifier);
      }
      // Both counters advance together, only for an admitted upstream attempt.
      this.db.prepare(`INSERT INTO rpc_budget VALUES (?, ?, 1)
        ON CONFLICT(day, scope) DO UPDATE SET requests=requests+1`).run(day, scope);
      this.db.prepare("DELETE FROM rpc_budget WHERE day < ?").run(day);
      this.db.prepare("DELETE FROM rpc_client_budget WHERE day < ?").run(day);
      return true;
    });
  }

  state() { return this.getMeta("state"); }
  close() { this.db.close(); }

  transaction(action) {
    this.db.exec("BEGIN IMMEDIATE");
    try { const result = action(); this.db.exec("COMMIT"); return result; }
    catch (error) { this.db.exec("ROLLBACK"); throw error; }
  }

  applyRange(from, end, logs, headers, stableBlockNumber) {
    const records = logs.map((log) => {
      const number = Number(BigInt(log.blockNumber));
      const position = Number(BigInt(log.logIndex));
      const header = headers.get(number);
      if (log.removed || log.address?.toLowerCase() !== this.contract || !header ||
          log.blockHash?.toLowerCase() !== header.hash || !isHash(log.transactionHash) ||
          number < from || number > end.number || !Number.isSafeInteger(position) || position < 0) {
        throw new Error("Inconsistent indexed event.");
      }
      const decoded = decodeEventLog({ abi: ABI, data: log.data, topics: log.topics, strict: true });
      const kinds = { IntentCreated: "created", BestBidChanged: "bid", SwapSettled: "settled", SwapExpired: "expired" };
      const kind = kinds[decoded.eventName];
      if (!kind) throw new Error("Unexpected contract event.");
      const args = decoded.args;
      return { number, position, hash: header.hash, tx: log.transactionHash.toLowerCase(),
        swapId: args.swapId.toLowerCase(), kind, user: kind === "created" ? args.user.toLowerCase() : null,
        payload: json({ args, timestamp: header.timestamp }) };
    });
    this.transaction(() => {
      this.db.prepare("INSERT OR REPLACE INTO headers VALUES (?, ?, ?, ?)").run(end.number, end.hash, end.parentHash, end.timestamp);
      // A replay replaces canonical event positions; this is index correctness,
      // not caching or deduplicating incoming RPC requests.
      this.db.prepare("DELETE FROM events WHERE block_number BETWEEN ? AND ?").run(from, end.number);
      const insert = this.db.prepare("INSERT INTO events VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
      for (const r of records) insert.run(r.number, r.position, r.hash, r.tx, r.swapId, r.kind, r.user, r.payload);
      this.setMeta("state", { ...this.state(), blockNumber: end.number, blockHash: end.hash,
        blockTimestamp: end.timestamp, stableBlockNumber, caughtUp: false, stale: true });
    });
  }

  history(user, { limit = 50, cursor } = {}) {
    const state = this.state();
    if (!state?.initialized) throw Object.assign(new Error("History index is still synchronizing."), { status: 503 });
    const snapshot = `${state.blockNumber}:${state.blockHash}`;
    let offset = 0;
    if (cursor) {
      const match = /^(\d+):(0x[\da-f]{64}):(\d{1,9})$/.exec(cursor);
      if (!match) throw Object.assign(new Error("Invalid history cursor."), { status: 400 });
      if (`${match[1]}:${match[2]}` !== snapshot) throw Object.assign(new Error("History changed; restart pagination."), { status: 409 });
      offset = Number(match[3]);
    }
    const creations = this.db.prepare(`SELECT * FROM events WHERE kind='created' AND user=?
      ORDER BY block_number DESC, log_index DESC LIMIT ? OFFSET ?`).all(user.toLowerCase(), limit + 1, offset);
    const swaps = creations.slice(0, limit).map((creation) => {
      const { args } = JSON.parse(creation.payload);
      const events = this.db.prepare("SELECT * FROM events WHERE swap_id=? ORDER BY block_number, log_index").all(creation.swap_id).map((row) => {
        const payload = JSON.parse(row.payload);
        return { kind: row.kind, transactionHash: row.tx_hash, blockNumber: String(row.block_number), logIndex: row.log_index,
          timestamp: payload.timestamp, ...(row.kind === "bid" ? { solver: payload.args.bestSolver, xmrAmount: payload.args.bidXmrAmount } : {}),
          ...(row.kind === "settled" ? { paymentTxid: payload.args.txid } : {}) };
      });
      return { swapId: creation.swap_id, user: creation.user, recipientAddress: hexToString(args.recipientAddress),
        ethPrincipal: args.ethPrincipal, minimumXmrAmount: String(args.minXmrAmount), minimumPaymentHeight: String(args.minPaymentHeight),
        randomxDifficulty: String(args.randomxDifficulty), auctionEndTimestamp: Number(args.auctionEndTimestamp),
        deadlineTimestamp: Number(args.deadlineTimestamp), events };
    });
    return { chainId: 1, contract: this.contract, deploymentBlock: String(this.firstBlock), user: user.toLowerCase(),
      blockNumber: String(state.blockNumber), blockHash: state.blockHash, blockTimestamp: state.blockTimestamp,
      indexedAt: state.indexedAt ?? 0,
      stale: Boolean(state.stale || !state.caughtUp || this.now() - state.indexedAt > 60_000 ||
        this.now() - state.blockTimestamp * 1000 > 120_000),
      swaps, nextCursor: creations.length > limit ? `${snapshot}:${offset + limit}` : null };
  }
}

export async function verifyDeployment(request) {
  const chain = await request("eth_chainId", []);
  const code = await request("eth_getCode", [CONTRACT, "latest"]);
  const first = blockHeader(await request("eth_getBlockByNumber", [hex(FIRST_BLOCK), false]));
  if (chain !== "0x1" || keccak256(code) !== DEPLOYMENT.runtimeCodeHash || first.hash !== DEPLOYMENT.deploymentBlockHash.toLowerCase()) {
    throw new Error("RPC did not verify the reviewed deployment.");
  }
}

export async function syncIndex(index, request, { chunkSize = 1000, maximumChunks = 100, now = Date.now } = {}) {
  try {
    const head = blockHeader(await request("eth_getBlockByNumber", ["latest", false]));
    if (head.number < index.firstBlock) throw new Error("RPC head is inconsistent.");
    const state = index.state();
    let from = state ? state.blockNumber + 1 : index.firstBlock;
    let replacement;
    if (state) {
      // Match the solver's operating assumption: only the current tip can be
      // replaced; one canonical successor makes its parent stable. This is not
      // Ethereum consensus finality. Old databases already retain the tip header.
      const stable = state.stableBlockNumber ?? state.blockNumber - 1;
      if (head.number < state.blockNumber || head.number <= stable) throw new Error("RPC head regressed behind the indexed checkpoint.");
      const stored = index.db.prepare("SELECT * FROM headers WHERE number=?").get(state.blockNumber);
      if (!stored || stored.hash !== state.blockHash) throw new Error("Index tip checkpoint is missing or inconsistent.");
      if (head.number === state.blockNumber) {
        if (head.hash !== state.blockHash) replacement = head;
      } else if (head.number !== state.blockNumber + 1 || head.parentHash !== state.blockHash) {
        const anchor = blockHeader(await request("eth_getBlockByNumber", [hex(state.blockNumber), false]));
        if (anchor.number !== state.blockNumber || (head.number === state.blockNumber + 1 && anchor.hash !== head.parentHash)) {
          throw new Error("RPC checkpoint does not match the selected head.");
        }
        if (anchor.hash !== state.blockHash) replacement = anchor;
      }
      if (replacement) {
        if (stable >= state.blockNumber || replacement.parentHash !== stored.parent_hash) {
          throw new Error("Reorganization exceeds the supported one-block tip model; operator review required.");
        }
        // Keep the old snapshot stale until its tip is atomically replaced,
        // including when the replacement block contains no contract events.
        from = state.blockNumber;
        index.setMeta("state", { ...state, stale: true, caughtUp: false });
      } else if (head.number > state.blockNumber) {
        // Persist this observation even if fetching the successor's logs fails.
        index.setMeta("state", { ...state, stableBlockNumber: state.blockNumber });
      }
    }
    let width = chunkSize;
    let chunks = 0;
    while (from <= head.number && chunks < maximumChunks) {
      const to = Math.min(head.number, from + width - 1);
      const before = to === head.number ? head : blockHeader(await request("eth_getBlockByNumber", [hex(to), false]));
      if (before.number !== to) throw new Error("RPC returned the wrong range-end block.");
      if (to === head.number - 1 && before.hash !== head.parentHash) throw new Error("RPC range end does not match the selected head's parent.");
      let logs;
      try {
        logs = await request("eth_getLogs", [{ address: index.contract, fromBlock: hex(from), toBlock: hex(to) }]);
        if (!Array.isArray(logs)) throw new Error("Invalid log response.");
      } catch (error) {
        if (width > 1 && error.status !== 429) { width = Math.max(1, Math.floor(width / 2)); continue; }
        throw error;
      }
      const headers = new Map([[before.number, before]]);
      if (replacement && replacement.number >= from && replacement.number <= to) {
        if (replacement.number === to && replacement.hash !== before.hash) throw new Error("Ethereum reorganized during indexing.");
        headers.set(replacement.number, replacement);
      }
      for (const log of logs) {
        const number = Number(BigInt(log.blockNumber));
        if (!Number.isSafeInteger(number) || number < from || number > to) throw new Error("Inconsistent indexed event block.");
        if (!headers.has(number)) headers.set(number, blockHeader(await request("eth_getBlockByNumber", [hex(number), false])));
        if (headers.get(number).number !== number) throw new Error("RPC returned the wrong event block.");
      }
      const after = blockHeader(await request("eth_getBlockByNumber", [hex(to), false]));
      if (after.number !== to || before.hash !== after.hash) throw new Error("Ethereum reorganized during indexing.");
      index.applyRange(from, after, logs, headers, Math.min(to, head.number - 1));
      from = to + 1;
      chunks++;
    }
    const current = index.state();
    const caughtUp = current?.blockNumber === head.number;
    if (current) index.transaction(() => {
      // Event timestamps are stored with events. The tip's parent hash is all
      // we need to bound a replacement; older header checkpoints can be pruned.
      index.db.prepare("DELETE FROM headers WHERE number <> ?").run(current.blockNumber);
      index.setMeta("state", { blockNumber: current.blockNumber, blockHash: current.blockHash,
        blockTimestamp: current.blockTimestamp, stableBlockNumber: current.stableBlockNumber ?? current.blockNumber - 1,
        initialized: Boolean(current.initialized || caughtUp), caughtUp, stale: !caughtUp,
        indexedAt: caughtUp ? now() : current.indexedAt });
    });
    return index.state();
  } catch (error) {
    if (index.state()) index.setMeta("state", { ...index.state(), stale: true, caughtUp: false });
    throw error;
  }
}

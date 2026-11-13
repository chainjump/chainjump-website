import { decodeFunctionData, encodeFunctionData, hexToString } from "viem";
import { ABI, CONTRACT, FIRST_BLOCK, IS_SEPTEMBER_DEPLOYMENT, isAddress, isHash } from "./protocol.mjs";

export class ApiError extends Error {
  constructor(message, status = 400, code = -32602, data) {
    super(message); this.status = status; this.code = code; this.data = data;
  }
}

export class RateLimitError extends ApiError {
  constructor(message, retryAt) {
    super(message, 429, -32005);
    this.retryAt = retryAt;
  }
}

const quantity = (value) => typeof value === "string" && /^0x(?:0|[1-9a-f][\da-f]*)$/i.test(value) && value.length <= 66;
const plainObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

export function validateRpc(body) {
  if (!plainObject(body) || body.jsonrpc !== "2.0" ||
      !(Number.isSafeInteger(body.id) || (typeof body.id === "string" && body.id.length <= 64)) ||
      typeof body.method !== "string" || !Array.isArray(body.params ?? [])) {
    throw new ApiError("One JSON-RPC request with an ID is required.");
  }
  if (Object.keys(body).some((key) => !["id", "jsonrpc", "method", "params"].includes(key))) throw new ApiError("Unsupported request field.");
  const params = body.params ?? [];
  const exact = (count) => { if (params.length !== count) throw new ApiError("Invalid parameter count."); };
  const block = (value, historical = false) => {
    if (["latest", "safe", "finalized"].includes(value)) return;
    // Single-block tracking reads must keep working even if the separate event
    // index is behind. Future blocks simply return not-found upstream.
    if (historical && quantity(value) && BigInt(value) >= BigInt(FIRST_BLOCK) && BigInt(value) <= BigInt(Number.MAX_SAFE_INTEGER)) return;
    throw new ApiError("Block is outside the permitted tracking range.");
  };
  let forwarded = params;
  switch (body.method) {
    case "eth_chainId": case "eth_blockNumber": case "eth_gasPrice": exact(0); break;
    case "eth_getBalance":
      exact(2); if (!isAddress(params[0])) throw new ApiError("Invalid account."); block(params[1]); break;
    case "eth_getTransactionCount":
      exact(2); if (!isAddress(params[0])) throw new ApiError("Invalid account."); block(params[1], true); break;
    case "eth_getTransactionReceipt": case "eth_getTransactionByHash":
      exact(1); if (!isHash(params[0])) throw new ApiError("Invalid transaction hash."); break;
    case "eth_getBlockByNumber":
      exact(2); block(params[0], true);
      if (typeof params[1] !== "boolean") throw new ApiError("Invalid block detail flag.");
      break;
    case "eth_call": case "eth_estimateGas": {
      if (body.method === "eth_call") exact(2);
      else if (params.length < 1 || params.length > 2) throw new ApiError("Invalid parameter count.");
      if (params.length === 2 && params[1] !== "latest") throw new ApiError("Simulation must use the latest block.");
      const call = params[0];
      if (!plainObject(call) || call.to?.toLowerCase() !== CONTRACT ||
          Object.keys(call).some((key) => !["to", "from", "data", "value", "gas", "gasPrice", "maxFeePerGas", "maxPriorityFeePerGas"].includes(key)) ||
          (call.from !== undefined && !isAddress(call.from)) ||
          typeof call.data !== "string" || call.data.length > 2050 || !/^0x(?:[\da-f]{2})+$/i.test(call.data)) {
        throw new ApiError("Only direct, bounded Chainjump calls are permitted.");
      }
      for (const key of ["value", "gas", "gasPrice", "maxFeePerGas", "maxPriorityFeePerGas"]) {
        if (call[key] !== undefined && !quantity(call[key])) throw new ApiError("Invalid call quantity.");
      }
      if (call.gas !== undefined && BigInt(call.gas) > 500_000n) throw new ApiError("Simulation gas limit exceeded.");
      try {
        const decoded = decodeFunctionData({ abi: ABI, data: call.data });
        const canonical = encodeFunctionData({ abi: ABI, functionName: decoded.functionName, args: decoded.args });
        if (canonical.toLowerCase() !== call.data.toLowerCase()) throw new Error();
        if (decoded.functionName === "createIntent") {
          if (IS_SEPTEMBER_DEPLOYMENT) throw new Error();
          const [recipient, amount, height, difficulty, window] = decoded.args;
          if (!/^[123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz]{95}$/.test(hexToString(recipient)) ||
              amount <= 0n || height <= 0n || difficulty <= 0n || window < 3600 || window > 86400 ||
              !call.from || BigInt(call.value ?? "0x0") <= 0n) throw new Error();
        } else if (decoded.functionName !== "expire" || !call.from || BigInt(call.value ?? "0x0") !== 0n) {
          throw new Error();
        }
      } catch { throw new ApiError("Unsupported or malformed Chainjump call."); }
      forwarded = [{ ...call, gas: call.gas ?? "0x7a120" }, ...params.slice(1)];
      break;
    }
    default: throw new ApiError("RPC method is not permitted.", 403, -32601);
  }
  return { method: body.method, params: forwarded, id: body.id };
}

// Admission limits are not a read cache: accepted identical requests remain
// independent upstream calls, including when they arrive concurrently.
export class Admission {
  constructor({ perMinute = 120, globalPerMinute = 1200, perClientConcurrent = 4, maximumConcurrent = 16,
    maximumClients = 10000, now = Date.now } = {}) {
    Object.assign(this, { perMinute, globalPerMinute, perClientConcurrent, maximumConcurrent, maximumClients, now });
    this.clients = new Map(); this.global = { tokens: globalPerMinute, at: now(), active: 0 };
  }
  admit(client) {
    const at = this.now();
    for (const [key, value] of this.clients) if (!value.active && at - value.at > 600_000) this.clients.delete(key);
    let entry = this.clients.get(client);
    if (!entry) {
      if (this.clients.size >= this.maximumClients) throw new ApiError("Too many clients. Retry later.", 429, -32005);
      entry = { tokens: this.perMinute, at, active: 0 }; this.clients.set(client, entry);
    }
    for (const [bucket, capacity] of [[entry, this.perMinute], [this.global, this.globalPerMinute]]) {
      bucket.tokens = Math.min(capacity, bucket.tokens + Math.max(0, at - bucket.at) * capacity / 60_000);
      bucket.at = at;
    }
    if (entry.tokens < 1 || this.global.tokens < 1 || entry.active >= this.perClientConcurrent || this.global.active >= this.maximumConcurrent) {
      throw new ApiError("Request limit reached. Retry later.", 429, -32005);
    }
    entry.tokens--; this.global.tokens--; entry.active++; this.global.active++;
    return () => { entry.active--; this.global.active--; };
  }
}

export async function readLimited(response, maximumBytes) {
  if (Number(response.headers.get("content-length")) > maximumBytes) {
    await response.body?.cancel(); throw new ApiError("Upstream response limit exceeded.", 502, -32000);
  }
  const reader = response.body.getReader();
  const chunks = []; let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maximumBytes) throw new ApiError("Upstream response limit exceeded.", 502, -32000);
      chunks.push(Buffer.from(value));
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } finally { await reader.cancel().catch(() => undefined); }
}

export class UpstreamRpc {
  constructor({ urls, index, liveDailyLimit = 500000, clientDailyLimit = 10000, indexDailyLimit = 100000, fetchImpl = fetch, timeout = 12000 }) {
    if (!Array.isArray(urls) || urls.length < 1 || urls.length > 2 || urls.some((url) => new URL(url).protocol !== "https:")) {
      throw new Error("One or two HTTPS server-side RPC endpoints are required.");
    }
    Object.assign(this, { urls, index, liveDailyLimit, clientDailyLimit, indexDailyLimit, fetchImpl, timeout });
    this.sequence = 0;
  }
  async request(method, params, { scope = "live", endpoint, client } = {}) {
    if (scope === "live" && !client) throw new ApiError("Client address is required.", 500);
    const urls = endpoint === undefined ? this.urls : [this.urls[endpoint]];
    let last = new ApiError("Ethereum RPC is temporarily unavailable.", 502, -32000);
    for (const url of urls) {
      const retryAt = (Math.floor(this.index.now() / 86400000) + 1) * 86400000;
      if (!this.index.spendRequest(scope, scope === "index" ? this.indexDailyLimit : this.liveDailyLimit,
        scope === "live" ? { client, clientLimit: this.clientDailyLimit } : {})) {
        throw new RateLimitError("Daily RPC request limit reached. Try again after midnight UTC.", retryAt);
      }
      try {
        const id = ++this.sequence;
        const response = await this.fetchImpl(url, { method: "POST", redirect: "error", cache: "no-store",
          headers: { "content-type": "application/json", "accept": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id, method, params }), signal: AbortSignal.timeout(this.timeout) });
        if (!response.ok) { await response.body?.cancel(); throw new Error("Upstream HTTP failure."); }
        const body = await readLimited(response, 4 * 1024 * 1024);
        if (body?.jsonrpc !== "2.0" || body.id !== id) throw new Error("Invalid upstream response.");
        if (body.error) {
          const data = typeof body.error.data === "string" && /^0x[\da-f]*$/i.test(body.error.data) && body.error.data.length <= 32768
            ? body.error.data : undefined;
          // Never reflect upstream messages/URLs/headers or arbitrary error data.
          if (data !== undefined || body.error.code === 3) throw new ApiError("Contract execution reverted.", 200, 3, data);
          throw new Error("Upstream RPC failure.");
        }
        if (!Object.hasOwn(body, "result")) throw new Error("Missing upstream result.");
        return body.result;
      } catch (error) {
        if (error instanceof ApiError && error.status === 200) throw error;
        if (error instanceof ApiError) last = error;
      }
    }
    throw last;
  }
}

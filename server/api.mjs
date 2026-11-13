#!/usr/bin/env node
import http from "node:http";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { isIP } from "node:net";
import { EventIndex, syncIndex, verifyDeployment } from "./event-index.mjs";
import { Admission, ApiError, UpstreamRpc, validateRpc } from "./rpc.mjs";
import { IS_SEPTEMBER_DEPLOYMENT, isAddress, json } from "./protocol.mjs";
import site from "../site.json" with { type: "json" };

const MAX_BODY = 16384;
const ONION_ORIGIN = `http://${site.onionHostname}`;
function respond(response, status, body, retryAt) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store",
    "x-content-type-options": "nosniff", ...(status === 429 ? {
      "retry-after": String(retryAt ? Math.max(1, Math.ceil((retryAt - Date.now()) / 1000)) : 10),
    } : {}) });
  response.end(json(body));
}

async function requestBody(request) {
  if (request.headers["content-encoding"] || !request.headers["content-type"]?.startsWith("application/json") ||
      Number(request.headers["content-length"]) > MAX_BODY) throw new ApiError("Invalid or oversized request body.", 413);
  const chunks = []; let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > MAX_BODY) throw new ApiError("Request body is too large.", 413);
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw new ApiError("Invalid JSON.", 400, -32700); }
}

export function createApi({ index, rpc, swapsEnabled = false, origins = ["https://chainjump.org", ONION_ORIGIN], admission = new Admission(),
  historyAdmission = new Admission({ perMinute: 120, globalPerMinute: 2400 }) }) {
  return http.createServer({ requestTimeout: 15000, headersTimeout: 10000, maxHeaderSize: 8192 }, async (request, response) => {
    let release; let requestId = null;
    try {
      const url = new URL(request.url, "http://localhost");
      if (url.href.length > 512) throw new ApiError("Request URL is too long.", 414);
      if (request.headers.origin && !origins.includes(request.headers.origin)) throw new ApiError("Origin is not permitted.", 403);
      const suppliedIp = request.headers["x-chainjump-client-ip"];
      // This listener is loopback-only. Nginx overwrites, never appends, this header.
      const client = typeof suppliedIp === "string" && isIP(suppliedIp) ? suppliedIp : request.socket.remoteAddress;
      if (url.pathname === "/api/health" && request.method === "GET") {
        const state = index.state();
        const healthy = state?.initialized && state.caughtUp && !state.stale && Date.now() - state.indexedAt <= 60000 && Date.now() - state.blockTimestamp * 1000 <= 120000;
        respond(response, healthy ? 200 : 503, { healthy: Boolean(healthy), indexedBlock: state?.blockNumber ?? null,
          swapsEnabled: healthy === true && swapsEnabled === true }); return;
      }
      if (url.pathname === "/api/history" && request.method === "GET") {
        release = historyAdmission.admit(client);
        const user = url.searchParams.get("user");
        const limitText = url.searchParams.get("limit") ?? "50";
        if (!isAddress(user) || !/^\d{1,3}$/.test(limitText) || Number(limitText) < 1 || Number(limitText) > 100 ||
            [...url.searchParams.keys()].some((key) => !["user", "limit", "cursor"].includes(key) || url.searchParams.getAll(key).length !== 1)) {
          throw new ApiError("Invalid history query.");
        }
        respond(response, 200, index.history(user, { limit: Number(limitText), cursor: url.searchParams.get("cursor") })); return;
      }
      if (url.pathname === "/api/rpc" && request.method === "POST" && !url.search) {
        // Reserve before reading the body so malformed requests are limited too.
        release = admission.admit(client);
        const body = await requestBody(request);
        requestId = typeof body?.id === "string" && body.id.length <= 64 || Number.isSafeInteger(body?.id) ? body.id : null;
        const validated = validateRpc(body);
        const result = await rpc.request(validated.method, validated.params, { client });
        respond(response, 200, { jsonrpc: "2.0", id: validated.id, result }); return;
      }
      throw new ApiError("Not found.", 404, -32601);
    } catch (error) {
      const known = error instanceof ApiError || [400, 409, 503].includes(error.status);
      respond(response, known ? error.status : 500, { jsonrpc: "2.0", id: requestId,
        error: { code: error.code ?? -32000, message: known ? error.message : "Request could not be completed.",
          ...(error.data !== undefined ? { data: error.data } : {}) } }, error.retryAt);
    } finally { release?.(); }
  });
}

function positiveInteger(name, fallback) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(`Invalid ${name}.`);
  return value;
}

async function run() {
  const filename = IS_SEPTEMBER_DEPLOYMENT
    ? process.env.CHAINJUMP_SEPTEMBER_INDEX_PATH || "/var/lib/chainjump-api/history.sqlite"
    : process.env.CHAINJUMP_INDEX_PATH || "/var/lib/chainjump-api/history-sp1-6.10.0-20261113-full.sqlite";
  await mkdir(path.dirname(filename), { recursive: true, mode: 0o700 });
  const index = new EventIndex(filename);
  const urls = [process.env.CHAINJUMP_WEB_RPC_PRIMARY, process.env.CHAINJUMP_WEB_RPC_SECONDARY].filter(Boolean);
  const rpc = new UpstreamRpc({ urls, index,
    liveDailyLimit: positiveInteger("CHAINJUMP_WEB_RPC_DAILY_LIMIT", 500000),
    clientDailyLimit: positiveInteger("CHAINJUMP_WEB_RPC_CLIENT_DAILY_LIMIT", 10000),
    indexDailyLimit: positiveInteger("CHAINJUMP_INDEX_RPC_DAILY_LIMIT", 100000) });
  // Verify each configured endpoint before exposing any proxied reads.
  for (let endpoint = 0; endpoint < urls.length; endpoint++) {
    await verifyDeployment((method, params) => rpc.request(method, params, { scope: "index", endpoint }));
  }
  const admission = new Admission({
    perMinute: positiveInteger("CHAINJUMP_WEB_RPC_CLIENT_REQUESTS_PER_MINUTE", 120),
    globalPerMinute: positiveInteger("CHAINJUMP_WEB_RPC_GLOBAL_REQUESTS_PER_MINUTE", 1200),
  });
  const server = createApi({ index, rpc, admission, swapsEnabled: !IS_SEPTEMBER_DEPLOYMENT && process.env.CHAINJUMP_SWAPS_ENABLED === "true",
    origins: [...(process.env.CHAINJUMP_WEB_ORIGINS || "https://chainjump.org").split(","), ONION_ORIGIN] });
  const port = IS_SEPTEMBER_DEPLOYMENT ? positiveInteger("CHAINJUMP_SEPTEMBER_API_PORT", 8788) : positiveInteger("CHAINJUMP_API_PORT", 8787);
  server.listen(port, "127.0.0.1");
  let stopped = false;
  const stop = () => { stopped = true; server.close(); };
  process.on("SIGTERM", stop); process.on("SIGINT", stop);
  console.log("Chainjump read API started on loopback; live RPC caching and deduplication are disabled.");
  let failureReported = false;
  while (!stopped) {
    try {
      await syncIndex(index, (method, params) => rpc.request(method, params, { scope: "index" }));
      failureReported = false;
    } catch {
      // Do not leak endpoint credentials or wallet query details into logs.
      if (!failureReported) console.error("Event index refresh failed; the last stored snapshot is marked stale.");
      failureReported = true;
    }
    if (!stopped) await new Promise((resolve) => setTimeout(resolve, positiveInteger("CHAINJUMP_INDEX_POLL_MS", 3000)));
  }
  index.close();
}

if (import.meta.url === (process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : "")) {
  run().catch(() => { console.error("Chainjump API startup failed. Check its private configuration, database, and upstream access."); process.exitCode = 1; });
}

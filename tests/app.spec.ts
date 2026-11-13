import { expect, test, type Page } from "@playwright/test";
import { decodeFunctionData, encodeEventTopics, toHex, type Hex } from "viem";
import { CONTRACT_ADDRESS, CONTRACT_DEPLOYMENT_BLOCK, CHAINJUMP_ABI } from "../src/lib/contract";
import { MONERO_NODES } from "../src/lib/monero-network";
import site from "../site.json" with { type: "json" };
import { PENDING_STORAGE_KEY } from "../src/lib/pending-transactions";
import september from "../src/lib/fixtures/v05-mainnet-deployment.json" with { type: "json" };

const TEST_ACCOUNT = "0x1111111111111111111111111111111111111111";
const TOR_ORIGIN = `http://${site.onionHostname}`;

test.beforeEach(async ({ page }) => {
  // Operational flows use an explicitly available test service; production defaults to paused.
  await page.route("**/api/health", (route) => route.fulfill({ contentType: "application/json",
    body: JSON.stringify({ healthy: true, swapsEnabled: true }) }));
});

test("paused service blocks new intents and leaves history accessible", async ({ page }) => {
  await blockExternalRequests(page);
  await page.route("**/api/health", (route) => route.fulfill({ contentType: "application/json",
    body: JSON.stringify({ healthy: true, swapsEnabled: false }) }));
  await openSwap(page);
  await expect(page.getByRole("button", { name: "New swaps paused" })).toBeDisabled();
  await expect(page.getByText("New swaps are paused until the solver service is available.", { exact: false })).toBeVisible();
  await page.getByRole("navigation").getByRole("button", { name: "History" }).click();
  await expect(page.getByRole("heading", { name: "History", exact: true })).toBeVisible();
});

test("September history keeps refunds bound to the old contract and survives switching releases", async ({ page }) => {
  await blockExternalRequests(page);
  await installMetaMaskStub(page);
  const swapId = toHex(903n, { size: 32 });
  const head = BigInt(september.deploymentBlock) + 500n;
  const simulations: string[] = [];
  await page.route("**/september/api/history?*", async (route) => {
    const now = Math.floor(Date.now() / 1000);
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({
      chainId: 1, contract: september.address, deploymentBlock: String(september.deploymentBlock),
      user: TEST_ACCOUNT, blockNumber: String(head), blockHash: toHex(head, { size: 32 }),
      blockTimestamp: now, indexedAt: Date.now(), stale: false, nextCursor: null,
      swaps: [{ swapId, user: TEST_ACCOUNT, recipientAddress: "4".repeat(95), ethPrincipal: "100000000000000",
        minimumXmrAmount: "1", minimumPaymentHeight: "1", randomxDifficulty: "1",
        auctionEndTimestamp: now - 60, deadlineTimestamp: now + 3540,
        events: [{ kind: "created", transactionHash: toHex(904n, { size: 32 }),
          blockNumber: String(september.deploymentBlock), logIndex: 0, timestamp: now - 121 }] }],
    }) });
  });
  await page.route("**/september/api/rpc", async (route) => {
    const body = route.request().postDataJSON();
    if (body.method === "eth_call") simulations.push(body.params[0].to);
    const result = body.method === "eth_blockNumber" ? toHex(head) : body.method === "eth_chainId" ? "0x1" : "0x";
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ jsonrpc: "2.0", id: body.id, result }) });
  });
  await page.goto("/september/#history");
  await expect(page.getByText("September deployment: history and refunds only.", { exact: false })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("banner").getByRole("button", { name: "Connect wallet" }).click();
  await page.getByRole("button", { name: "Claim refund" }).click();
  await expect(page.getByText("Refund not completed", { exact: true })).toBeVisible();
  expect(simulations).toEqual([september.address]);
  const submitted = await page.evaluate(() => (window as unknown as { walletTransactions: { to: string; data: Hex }[] }).walletTransactions);
  expect(submitted[0]?.to.toLowerCase()).toBe(september.address);
  expect(decodeFunctionData({ abi: CHAINJUMP_ABI, data: submitted[0]!.data })).toMatchObject({ functionName: "expire", args: [swapId] });
  const oldRecords = JSON.stringify({ version: 1, chainId: 1, contract: september.address, transactions: [] });
  await page.evaluate((records) => localStorage.setItem("chainjump.pending.v1", records), oldRecords);
  await page.getByRole("link", { name: "View current history" }).click();
  await expect(page.getByRole("link", { name: "View September history and refunds" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("chainjump.pending.v1"))).toBe(oldRecords);
  await page.getByRole("link", { name: "View September history and refunds" }).click();
  await page.getByRole("navigation").getByRole("button", { name: "Swap", exact: true }).click();
  await expect(page).toHaveURL(/\/#swap$/);
  await expect(page.getByRole("dialog", { name: "Mainnet testing" })).toBeVisible();
});

async function continueThroughTestingNotice(page: Page) {
  await page.getByRole("dialog", { name: "Mainnet testing" }).getByRole("button", { name: "Continue", exact: true }).click();
}

async function openSwap(page: Page) {
  await page.goto("/");
  await continueThroughTestingNotice(page);
}

async function blockExternalRequests(page: Page) {
  await page.route(/^https:\/\//, (route) => route.abort("blockedbyclient"));
  await page.route("**/api/kucoin/**", (route) => route.abort("blockedbyclient"));
  await page.route("**/api/rpc", (route) => route.abort("blockedbyclient"));
  await page.route("**/api/history?*", (route) => route.abort("blockedbyclient"));
}

async function installMetaMaskStub(page: Page) {
  await page.addInitScript((account) => {
    let connected = false;
    let selectedAccount = account;
    let selectedChain = "0x1";
    const walletRequests: string[] = [];
    const walletTransactions: unknown[] = [];
    Object.defineProperty(window, "walletRequests", { value: walletRequests });
    Object.defineProperty(window, "walletTransactions", { value: walletTransactions });
    const listeners = new Map<string, (...parameters: unknown[]) => void>();
    const provider = {
      isMetaMask: true,
      request: async ({ method, params }: { method: string; params?: unknown[] }) => {
        walletRequests.push(method);
        if (method === "eth_accounts") return connected ? [selectedAccount] : [];
        if (method === "eth_requestAccounts") {
          connected = true;
          return [selectedAccount];
        }
        if (method === "eth_chainId") return selectedChain;
        if (method === "eth_sendTransaction") {
          walletTransactions.push(params?.[0]);
          throw { code: 4001, message: "Request rejected in MetaMask." };
        }
        if (method === "wallet_switchEthereumChain") return null;
        if (method === "wallet_revokePermissions") {
          connected = false;
          listeners.get("accountsChanged")?.([]);
          return null;
        }
        throw new Error(`Unexpected wallet method: ${method}`);
      },
      on: (event: string, listener: (...parameters: unknown[]) => void) => listeners.set(event, listener),
      removeListener: (event: string) => listeners.delete(event),
      emit: (event: string, value: unknown) => {
        if (event === "accountsChanged" && Array.isArray(value)) {
          connected = value.length > 0;
          if (connected) selectedAccount = value[0];
        }
        if (event === "chainChanged" && typeof value === "string") selectedChain = value;
        listeners.get(event)?.(value);
      },
    };
    Object.defineProperty(window, "ethereum", { value: provider, configurable: true });
  }, TEST_ACCOUNT);
}

async function emitWalletEvent(page: Page, event: string, value: unknown) {
  await page.evaluate(({ event, value }) => {
    const provider = window.ethereum as unknown as { emit: (event: string, value: unknown) => void };
    provider.emit(event, value);
  }, { event, value });
}

async function mockIndexedHistory(page: Page, onRead: () => void | Promise<void> = () => {}) {
  await page.route("**/api/history?*", async (route) => {
    await onRead();
    const now = await page.evaluate(() => Date.now());
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({
      chainId: 1, contract: CONTRACT_ADDRESS, deploymentBlock: String(CONTRACT_DEPLOYMENT_BLOCK),
      user: new URL(route.request().url()).searchParams.get("user"),
      blockNumber: String(CONTRACT_DEPLOYMENT_BLOCK + 5n), blockHash: toHex(1n, { size: 32 }),
      blockTimestamp: Math.floor(now / 1000),
      indexedAt: now, stale: false, swaps: [], nextCursor: null,
    }) });
  });
}

async function mockKucoinMarket(page: Page, requests: string[] = [], ethUsdt = () => "2500") {
  await page.route("**/api/kucoin/**", async (route) => {
    requests.push(new URL(route.request().url()).pathname);
    const now = await page.evaluate(() => Date.now());
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        source: "KuCoin",
        ethUsdt: ethUsdt(),
        xmrUsdt: "500",
        marketTimestamp: now,
        cachedAt: now,
      }),
    });
  });
  await page.route(/^https:\/\//, (route) => route.abort("blockedbyclient"));
}

async function mockEthereumForMaximumBalance(page: Page) {
  await page.route(/^https:\/\//, (route) => route.abort("blockedbyclient"));
  await page.route("**/api/rpc", async (route) => {
    const payload = route.request().postDataJSON();
    const results: Record<string, string> = {
      eth_estimateGas: "0x186a0",
      eth_gasPrice: "0x2540be400",
      eth_getBalance: "0xde0b6b3a7640000",
    };
    expect(Array.isArray(payload)).toBe(false);
    expect(results).toHaveProperty(payload.method);
    await route.fulfill({ contentType: "application/json",
      body: JSON.stringify({ jsonrpc: "2.0", id: payload.id, result: results[payload.method] }) });
  });
  await mockIndexedHistory(page);
}

async function mockMoneroNetwork(page: Page, onRead = () => {}) {
  for (const { url } of MONERO_NODES) {
    await page.route(`${url}/get_info`, (route) => {
      onRead();
      return route.fulfill({ contentType: "application/json",
        body: JSON.stringify({ status: "OK", mainnet: true, synchronized: true, untrusted: false,
          height: 3_750_000, target_height: 0, wide_difficulty: "0x1000" }) });
    });
  }
}

for (const width of [1280, 320]) test(`mainnet testing notice gates new swaps with one button at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 720 });
  await blockExternalRequests(page);
  await page.goto("/");

  const notice = page.getByRole("dialog", { name: "Mainnet testing" });
  await expect(notice).toBeVisible();
  await expect(notice).toContainText("uses real ETH and XMR.");
  await expect(notice).toContainText("Bugs may cause loss of funds.");
  await expect(notice).toContainText("Please read the docs before continuing.");
  await expect(notice.getByRole("link", { name: "read the docs" })).toHaveAttribute("href", "https://docs.chainjump.org/guides/create-swap/");
  await expect(notice.getByRole("link", { name: "read the docs" })).toHaveAttribute("target", "_blank");
  await expect(notice.getByRole("checkbox")).toHaveCount(0);
  await expect(notice.getByRole("button")).toHaveCount(1);
  await expect(notice.getByRole("button", { name: "Continue", exact: true })).toBeFocused();

  await page.keyboard.press("Escape");
  await page.mouse.click(4, 4);
  await expect(notice).toBeVisible();
  const amount = page.locator("#eth-amount");
  await amount.evaluate((input) => input.focus());
  await expect(amount).not.toBeFocused();
  await notice.getByRole("button", { name: "Continue", exact: true }).focus();
  for (let tab = 0; tab < 4; tab++) {
    await page.keyboard.press("Tab");
    // Native dialogs may move focus to browser chrome, reported as body, but
    // must never make controls on the underlying page keyboard-accessible.
    expect(await notice.evaluate((dialog) => document.activeElement === document.body || dialog.contains(document.activeElement))).toBe(true);
  }
  const bounds = await notice.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
  expect(bounds!.y).toBeGreaterThanOrEqual(0);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(720);
  expect(await notice.evaluate((dialog) => dialog.scrollWidth <= dialog.clientWidth)).toBe(true);

  // Existing swaps remain reachable without acknowledging new-swap risks.
  await notice.getByRole("link", { name: "View history and refunds" }).click();
  await expect(notice).toHaveCount(0);
  await expect(page).toHaveURL(/#history$/);
  await expect(page.getByText("Connect to see your history")).toBeVisible();
  await page.reload();
  await expect(notice).toHaveCount(0);
  const navigation = page.getByRole("navigation", { name: "Primary navigation" });
  await navigation.getByRole("button", { name: "Swap", exact: true }).click();
  await expect(notice).toBeVisible();

  await continueThroughTestingNotice(page);
  await expect(notice).toHaveCount(0);
  await expect(amount).toBeFocused();
  await amount.fill("0.01");
  await navigation.getByRole("button", { name: "History", exact: true }).click();
  await navigation.getByRole("button", { name: "Swap", exact: true }).click();
  await expect(notice).toHaveCount(0);
  await expect(amount).toHaveValue("0.01");
  await page.reload();
  await expect(notice).toBeVisible();
});

for (const gatewayAvailable of [true, false]) test(
  gatewayAvailable ? "intent review needs no public Ethereum RPCs and still enforces the wallet network"
    : "an unavailable gateway blocks intent review without requesting a wallet signature",
  async ({ page }) => {
    const unexpectedExternalRequests: string[] = [];
    const ethereumMethods: string[] = [];
    const moneroOrigins = new Set(MONERO_NODES.map(({ url }) => new URL(url).origin));
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.protocol === "https:" && !moneroOrigins.has(url.origin)) unexpectedExternalRequests.push(url.origin);
      if (url.pathname === "/api/rpc") ethereumMethods.push(request.postDataJSON().method);
    });
    await installMetaMaskStub(page);
    await mockEthereumForMaximumBalance(page);
    await mockKucoinMarket(page);
    await mockMoneroNetwork(page);
    if (!gatewayAvailable) await page.route("**/api/rpc", (route) => route.fulfill({ status: 503, body: "Unavailable" }));
    await openSwap(page);
    await page.getByRole("banner").getByRole("button", { name: "Connect wallet" }).click();
    await page.getByLabel("ETH to swap").fill("0.0001");
    await page.getByRole("textbox", { name: "Monero recipient" }).fill(
      "8AW7SotwFrqfAKnibspuuhfowW4g3asvpQvdrTmPcpNr2GmXPtBBSxUPZQATAt8Vw2hiX9GDyxB4tMNgHjwt8qYsCeFDVvn",
    );
    await page.getByRole("button", { name: "Review swap", exact: true }).click();
    if (gatewayAvailable) {
      const review = page.getByRole("dialog");
      await expect(review).toBeVisible();
      await review.getByRole("checkbox").check();
      await emitWalletEvent(page, "chainChanged", "0xa");
      await review.locator(".review-submit").click();
      await expect(review.getByText(/Reconnect the reviewed wallet on Ethereum mainnet/)).toBeVisible();
    } else {
      await expect(page.getByText("Could not refresh your ETH balance. Try again.", { exact: true })).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }
    expect(unexpectedExternalRequests).toEqual([]);
    expect(ethereumMethods.length).toBeGreaterThan(0);
    expect(ethereumMethods.every((method) => method === "eth_getBalance")).toBe(true);
    const walletRequests = await page.evaluate(() => (window as unknown as { walletRequests: string[] }).walletRequests);
    expect(walletRequests).not.toContain("eth_sendTransaction");
  },
);

for (const scenario of [
  { name: "wallet disconnection", reconnect: false, reverted: false },
  { name: "wallet reconnection", reconnect: true, reverted: false },
  { name: "a reverted refund after reconnection", reconnect: true, reverted: true },
  { name: "website quota exhaustion", reconnect: true, reverted: false, rateLimited: true },
  { name: "a refund cancellation during a quota pause", reconnect: true, reverted: false, rateLimited: true, replacement: "cancel" },
  { name: "a refund speed-up during a quota pause", reconnect: true, reverted: false, rateLimited: true, replacement: "speedup" },
]) test(`refund tracking survives reload and ${scenario.name} without a second signature`, async ({ page }) => {
  const rateLimited = "rateLimited" in scenario;
  const replaced = "replacement" in scenario;
  const cancelled = replaced && scenario.replacement === "cancel";
  if (rateLimited) await page.clock.install();
  const hash = toHex(31n, { size: 32 });
  const confirmedHash = replaced ? toHex(33n, { size: 32 }) : hash;
  const swapId = toHex(32n, { size: 32 });
  const blockNumber = CONTRACT_DEPLOYMENT_BLOCK + 50n;
  const blockHash = toHex(blockNumber, { size: 32 });
  let mined = false;
  let blocked = rateLimited;
  let receiptReads = 0;
  let balanceReads = 0;
  await blockExternalRequests(page);
  await page.addInitScript(({ account, hash, block }) => {
    let connected = false;
    const state = window as unknown as { ethereum: unknown; signatureRequests: number };
    state.signatureRequests = 0;
    state.ethereum = { isMetaMask: true, on() {}, removeListener() {}, request: async ({ method }: { method: string }) => {
      if (method === "eth_accounts") return connected ? [account] : [];
      if (method === "eth_requestAccounts") { connected = true; return [account]; }
      if (method === "eth_chainId") return "0x1";
      if (method === "eth_call") return "0x";
      if (method === "eth_blockNumber") return block;
      if (method === "eth_getTransactionByHash") return { hash, from: account, nonce: "0x7" };
      if (method === "eth_sendTransaction") { state.signatureRequests++; return hash; }
      throw new Error(`Unexpected wallet request: ${method}`);
    } };
  }, { account: TEST_ACCOUNT, hash, block: toHex(blockNumber) });
  await page.route("**/api/history?*", async (route) => {
    const now = Math.floor(Date.now() / 1000);
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ chainId: 1, contract: CONTRACT_ADDRESS,
      deploymentBlock: String(CONTRACT_DEPLOYMENT_BLOCK), user: TEST_ACCOUNT, blockNumber: String(blockNumber), blockHash,
      blockTimestamp: now, indexedAt: Date.now(), stale: false,
      nextCursor: null, swaps: [{ swapId, user: TEST_ACCOUNT, recipientAddress: "4".repeat(95), ethPrincipal: "1000000000000000",
        minimumXmrAmount: "1", minimumPaymentHeight: "1", randomxDifficulty: "1", auctionEndTimestamp: now - 60,
        deadlineTimestamp: now + 3540, events: [{ kind: "created", transactionHash: toHex(30n, { size: 32 }),
          blockNumber: String(CONTRACT_DEPLOYMENT_BLOCK), logIndex: 0, timestamp: now - 121 },
        ...(mined && !scenario.reverted && !cancelled ? [{ kind: "expired", transactionHash: confirmedHash, blockNumber: String(blockNumber), logIndex: 0, timestamp: now }] : [])] }] }) });
  });
  await page.route("**/api/rpc", async (route) => {
    const body = route.request().postDataJSON();
    if (blocked) {
      await route.fulfill({ status: 429, headers: { "retry-after": "60" }, contentType: "application/json",
        body: JSON.stringify({ jsonrpc: "2.0", id: body.id, error: { code: -32005, message: "Daily request limit reached" } }) });
      return;
    }
    let result: unknown = "0x0";
    if (body.method === "eth_call") result = "0x";
    else if (body.method === "eth_chainId") result = "0x1";
    else if (body.method === "eth_getBalance") { balanceReads++; result = toHex(10n ** 18n); }
    else if (body.method === "eth_blockNumber") result = toHex(blockNumber);
    else if (body.method === "eth_getTransactionCount") result = mined ? "0x8" : "0x7";
    else if (body.method === "eth_getTransactionByHash") result = mined && replaced ? null : { hash, from: TEST_ACCOUNT, to: CONTRACT_ADDRESS, nonce: "0x7", type: "0x2" };
    else if (body.method === "eth_getBlockByNumber") result = { number: toHex(blockNumber), hash: blockHash, timestamp: toHex(Math.floor(Date.now() / 1000)),
      transactions: mined ? [{ hash: confirmedHash, from: TEST_ACCOUNT, nonce: "0x7" }] : [] };
    else if (body.method === "eth_getTransactionReceipt") {
      receiptReads++;
      result = mined && body.params[0] === confirmedHash ? { transactionHash: confirmedHash, blockHash, blockNumber: toHex(blockNumber), from: TEST_ACCOUNT, to: cancelled ? TEST_ACCOUNT : CONTRACT_ADDRESS,
        transactionIndex: "0x0", status: scenario.reverted ? "0x0" : "0x1", type: "0x2", cumulativeGasUsed: "0x5208", gasUsed: "0x5208", effectiveGasPrice: "0x1",
        logsBloom: "0x", contractAddress: null, logs: cancelled ? [] : [{ address: CONTRACT_ADDRESS, transactionHash: confirmedHash, transactionIndex: "0x0",
          blockHash, blockNumber: toHex(blockNumber), logIndex: "0x0", removed: false, data: "0x",
          topics: encodeEventTopics({ abi: CHAINJUMP_ABI, eventName: "SwapExpired", args: { swapId } }) }] } : null;
    }
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ jsonrpc: "2.0", id: body.id, result }) });
  });
  await page.goto("/#history");
  await page.getByRole("banner").getByRole("button", { name: "Connect wallet" }).click();
  await page.getByRole("button", { name: "Claim refund" }).click();
  await expect(page.getByText("Refund submitted", { exact: true })).toBeVisible();
  if (rateLimited) {
    await expect(page.getByText(/Confirmation checks resume after/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Check again" })).toBeDisabled();
  }
  // The nonce must be persisted while gateway reads are still blocked.
  await expect.poll(() => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "{}").transactions?.[0]?.nonce, PENDING_STORAGE_KEY)).toBe(7);
  await expect.poll(() => page.evaluate(() => (window as unknown as { signatureRequests: number }).signatureRequests)).toBe(1);
  if (replaced) mined = true; // The original disappears before the quota reset/reload.
  const before = receiptReads;
  await page.reload();
  await expect(page.getByRole("banner").getByRole("button", { name: "Connect wallet" })).toBeVisible();
  await expect(page.getByText(/1 transaction awaiting confirmation/)).toBeVisible();
  if (rateLimited) await expect(page.getByText(/Confirmation checks resume after/)).toBeVisible();
  else await expect.poll(() => receiptReads).toBeGreaterThan(before);
  if (scenario.reconnect) await page.getByRole("banner").getByRole("button", { name: "Connect wallet" }).click();
  expect(balanceReads).toBe(0); // History and pending tracking do not poll balances.
  mined = true;
  if (rateLimited) { blocked = false; await page.clock.runFor(60_001); }
  else await page.getByRole("button", { name: "Check again" }).click();
  await expect(page.locator(".toast").getByText(scenario.reverted || cancelled ? "Refund not completed" : "Escrow refunded", { exact: true })).toBeVisible();
  await expect.poll(() => balanceReads).toBe(scenario.reconnect ? 1 : 0);
  expect(await page.evaluate(() => (window as unknown as { signatureRequests: number }).signatureRequests)).toBe(0);
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "{}").transactions, PENDING_STORAGE_KEY)).toEqual([]);
  if (cancelled) await expect(page.getByRole("button", { name: "Claim refund" })).toBeEnabled();
});

for (const limited of [false, true]) test(`old pending records retain slow polling across reloads${limited ? " and respect a quota pause" : ""}`, async ({ page }) => {
  await blockExternalRequests(page);
  await installMetaMaskStub(page);
  const clockStart = new Date("2026-09-15T12:00:00Z");
  await page.clock.install({ time: clockStart });
  await page.clock.pauseAt(new Date(clockStart.getTime() + 1000));
  const submittedAt = clockStart.getTime() - 7_200_000;
  const record = { hash: toHex(401n, { size: 32 }), account: TEST_ACCOUNT, fromBlock: String(CONTRACT_DEPLOYMENT_BLOCK),
    nonce: 7, submittedAt, action: { kind: "refund", swapId: toHex(402n, { size: 32 }) } };
  await page.addInitScript(({ record, contract, key }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key,
      JSON.stringify({ version: 1, chainId: 1, contract, transactions: [record] }));
  }, { record, contract: CONTRACT_ADDRESS, key: PENDING_STORAGE_KEY });
  let calls = 0;
  let receiptReads = 0;
  let blocked = limited;
  await page.route("**/api/rpc", async (route) => {
    calls++;
    const body = route.request().postDataJSON();
    if (blocked) {
      await route.fulfill({ status: 429, headers: { "retry-after": "120" }, contentType: "application/json",
        body: JSON.stringify({ jsonrpc: "2.0", id: body.id, error: { code: -32005, message: "Daily request limit reached" } }) });
      return;
    }
    let result: unknown;
    if (body.method === "eth_getTransactionReceipt") { receiptReads++; result = null; }
    else if (body.method === "eth_blockNumber") result = toHex(CONTRACT_DEPLOYMENT_BLOCK + 5n);
    else if (body.method === "eth_getTransactionCount") result = "0x7";
    else throw new Error(`Unexpected tracking method: ${body.method}`);
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ jsonrpc: "2.0", id: body.id, result }) });
  });
  await page.goto("/#history");
  await expect(page.getByText(/1 transaction awaiting confirmation/)).toBeVisible();
  if (limited) {
    await expect(page.getByText(/Confirmation checks resume after/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Check again" })).toBeDisabled();
    await page.clock.runFor(119_999);
    expect(calls).toBe(1);
    blocked = false;
    await page.clock.runFor(1);
    await expect.poll(() => receiptReads).toBe(1);
    await expect.poll(() => calls).toBe(4);
  } else {
    await expect.poll(() => calls).toBe(3);
    expect(receiptReads).toBe(1);
    await page.clock.runFor(59_999);
    expect(receiptReads).toBe(1);
    await page.clock.runFor(1);
    await expect.poll(() => calls).toBe(6);
    expect(receiptReads).toBe(2);
  }
  const beforeReload = receiptReads;
  await page.reload();
  await expect.poll(() => receiptReads).toBe(beforeReload + 1);
  await expect(page.getByRole("button", { name: "Check again" })).toBeEnabled();
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).transactions[0].submittedAt, PENDING_STORAGE_KEY)).toBe(submittedAt);
  // Wait for the complete immediate poll before advancing the paused clock.
  await expect.poll(() => calls).toBe(limited ? 7 : 9);
  await page.clock.runFor(59_999);
  expect(receiptReads).toBe(beforeReload + 1);
  await page.clock.runFor(1);
  await expect.poll(() => receiptReads).toBe(beforeReload + 2);
});

test("renders only the tabbed swap widget and docs prompt when upstreams are unavailable", async ({ page }) => {
  await blockExternalRequests(page);
  await openSwap(page);

  await expect(page.getByRole("heading", { name: "Swap", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation").getByRole("button", { name: "Swap" })).toBeVisible();
  await expect(page.getByRole("navigation").getByRole("button", { name: "History" })).toBeVisible();
  await expect(page.getByRole("navigation").getByRole("link", { name: /Docs/ })).toBeVisible();
  const benefits = page.getByRole("region", { name: "Why Chainjump" });
  await expect(benefits.getByRole("heading", { name: "Decentralized" })).toBeVisible();
  await expect(benefits.getByText("Swaps occur entirely on-chain and are enforced by smart contracts", { exact: true })).toBeVisible();
  await expect(benefits.getByRole("heading", { name: "Zero protocol fees" })).toBeVisible();
  await expect(benefits.getByText("Solver quotes include their own pricing. Completion time depends on auctions, confirmations, and proving.")).toBeVisible();
  await expect(benefits.getByRole("heading", { name: "Refund deadlines" })).toBeVisible();
  await expect(benefits.getByText("Unsettled swaps become refundable after their deadlines. Refunds require an Ethereum transaction.")).toBeVisible();

  const benefitPositions = await benefits.locator(".benefit").evaluateAll((items) =>
    items.map((item) => {
      const bounds = item.getBoundingClientRect();
      const iconBounds = item.querySelector(".benefit-icon")?.getBoundingClientRect();
      return {
        x: Math.round(bounds.x),
        y: Math.round(bounds.y),
        iconCenterOffset: iconBounds
          ? Math.round(Math.abs(iconBounds.x + iconBounds.width / 2 - (bounds.x + bounds.width / 2)))
          : Number.POSITIVE_INFINITY,
      };
    }),
  );
  expect(benefitPositions).toHaveLength(3);
  expect(new Set(benefitPositions.map(({ y }) => y)).size).toBe(1);
  expect(benefitPositions[0]?.x).toBeLessThan(benefitPositions[1]?.x ?? 0);
  expect(benefitPositions[1]?.x).toBeLessThan(benefitPositions[2]?.x ?? 0);
  expect(benefitPositions.every(({ iconCenterOffset }) => iconCenterOffset <= 1)).toBe(true);

  await page.getByRole("navigation").getByRole("button", { name: "History" }).click();
  await expect(benefits).toHaveCount(0);
  await page.getByRole("navigation").getByRole("button", { name: "Swap" }).click();
  await expect(benefits).toBeVisible();

  const docsPrompt = page.locator(".docs-prompt");
  await expect(docsPrompt.getByRole("heading", { name: "Learn how it works" })).toBeVisible();
  await expect(docsPrompt.getByRole("link", { name: /Docs/ })).toHaveAttribute("href", "https://docs.chainjump.org");
  await expect(docsPrompt.getByRole("link", { name: /GitHub/ })).toHaveAttribute("href", "https://github.com/chainjump");
  await expect(docsPrompt.getByRole("link", { name: "Tor mirror" })).toHaveAttribute("href", TOR_ORIGIN);
  await expect(docsPrompt.locator(".resource-links > a").nth(2)).toHaveText("Tor mirror");
  await expect(page.getByLabel("Minimum XMR received")).toHaveJSProperty("tagName", "OUTPUT");
  await expect(page.getByText("From open rails", { exact: false })).toHaveCount(0);
  await expect(page.getByText("Use a fresh subaddress for privacy")).toHaveCount(0);
  await expect(page.locator(".settings-summary")).toHaveCount(0);

  await page.getByRole("button", { name: "Swap settings" }).click();
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
  await expect(page.getByText("Maximum slippage")).toBeVisible();
  await expect(page.getByLabel("Custom slippage")).toHaveValue("1.5");
  for (const preset of ["0.5%", "1%", "1.5%", "2%"] as const) {
    await expect(page.getByRole("button", { name: preset })).toBeVisible();
  }
  await page.getByRole("button", { name: "1%", exact: true }).click();
  await expect(page.getByText("Transactions may not complete if slippage is less than 1.5%.")).toBeVisible();
  await page.getByRole("button", { name: "1.5%", exact: true }).click();
  await expect(page.getByText("Transactions may not complete if slippage is less than 1.5%.")).toHaveCount(0);
  await expect(page.getByText("Settlement time")).toBeVisible();
  await expect(page.getByRole("button", { name: "24 hours" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("RandomX difficulty")).toBeVisible();
});

test("keeps the zero fixed deduction and selected slippage in preview and minimum", async ({ page }) => {
  const kucoinRequests: string[] = [];
  await mockKucoinMarket(page, kucoinRequests);
  await openSwap(page);

  await expect(page.getByText("KuCoin market · 1 ETH = 5 XMR")).toBeVisible();
  expect(kucoinRequests).toEqual(["/api/kucoin/quote"]);
  await page.getByLabel("ETH to swap").fill(".5");
  await expect(page.getByLabel("XMR received preview")).toHaveText("2.475");
  await expect(page.getByLabel("Minimum XMR received")).toHaveText("2.4625");
  await expect(page.getByText("No fixed XMR deduction")).toBeVisible();

  await page.getByLabel("ETH to swap").fill("1");
  await expect(page.getByLabel("XMR received preview")).toHaveText("4.95");
  await expect(page.getByLabel("Minimum XMR received")).toHaveText("4.925");

  await page.getByRole("button", { name: "Swap settings" }).click();
  await page.getByRole("button", { name: "2%" }).click();
  await expect(page.getByLabel("Custom slippage")).toHaveValue("2");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByLabel("XMR received preview")).toHaveText("4.95");
  await expect(page.getByLabel("Minimum XMR received")).toHaveText("4.9");

  await page.getByRole("button", { name: "Swap settings" }).click();
  await page.getByLabel("Custom slippage").fill("60");
  await expect(page.getByText("Slippage must be between 0% and 50%.")).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByLabel("Minimum XMR received")).toHaveText("4.9");

  await page.getByRole("button", { name: "Swap settings" }).click();
  await expect(page.getByLabel("Custom slippage")).toHaveValue("2");
  await page.getByLabel("Custom slippage").fill(".5");
  await expect(page.getByText("Transactions may not complete if slippage is less than 1.5%.")).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByLabel("Minimum XMR received")).toHaveText("4.975");
  await expect(page.getByText("Your minimum exceeds the estimated solver bid.", { exact: false })).toBeVisible();
});

for (const tightSlippage of [false, true]) test(
  `small-swap review and wallet calldata preserve exact amounts with ${tightSlippage ? "custom" : "default"} slippage`,
  async ({ page }) => {
    await blockExternalRequests(page);
    await installMetaMaskStub(page);
    await mockEthereumForMaximumBalance(page);
    await mockKucoinMarket(page);
    await mockMoneroNetwork(page);
    let simulations = 0;
    const minimum = tightSlippage ? 995_000_000n : 985_000_000n;
    await page.route("**/api/rpc", async (route) => {
      const body = route.request().postDataJSON();
      let result: Hex;
      if (body.method === "eth_call") {
        const decoded = decodeFunctionData({ abi: CHAINJUMP_ABI, data: body.params[0].data });
        expect(decoded.functionName).toBe("createIntent");
        expect(decoded.args[1]).toBe(minimum);
        simulations++;
        result = toHex(77n, { size: 32 });
      } else if (body.method === "eth_blockNumber") result = toHex(CONTRACT_DEPLOYMENT_BLOCK + 5n);
      else return route.fallback();
      await route.fulfill({ json: { jsonrpc: "2.0", id: body.id, result } });
    });
    await openSwap(page);
    await page.getByRole("banner").getByRole("button", { name: "Connect wallet" }).click();
    await page.getByLabel("ETH to swap").fill("0.0002");
    await page.getByRole("textbox", { name: "Monero recipient" }).fill(
      "8AW7SotwFrqfAKnibspuuhfowW4g3asvpQvdrTmPcpNr2GmXPtBBSxUPZQATAt8Vw2hiX9GDyxB4tMNgHjwt8qYsCeFDVvn",
    );
    if (tightSlippage) {
      await page.getByRole("button", { name: "Swap settings" }).click();
      await page.getByLabel("Custom slippage").fill("0.5");
      await page.getByRole("button", { name: "Done" }).click();
    }
    await expect(page.getByLabel("XMR received preview")).toHaveText("0.00099");
    await expect(page.getByLabel("Minimum XMR received")).toHaveText(tightSlippage ? "0.000995" : "0.000985");
    await page.getByRole("button", { name: "Review swap", exact: true }).click();
    const review = page.getByRole("dialog");
    await expect(review.getByLabel("Swap summary")).toContainText(`${tightSlippage ? "0.000995" : "0.000985"} XMR`);
    await expect(review.locator(".review-quote")).toContainText(`${tightSlippage ? "0.5" : "1.5"}% slippage applied`);
    await expect(review.locator(".review-quote")).toContainText("No fixed XMR deduction");
    await expect(review.getByRole("alert")).toHaveCount(tightSlippage ? 1 : 0);
    await review.getByRole("checkbox").check();
    await review.locator(".review-submit").click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { walletTransactions: unknown[] }).walletTransactions.length)).toBe(1);
    const [transaction] = await page.evaluate(() => (window as unknown as {
      walletTransactions: { to: Hex; data: Hex; value: Hex }[];
    }).walletTransactions);
    expect(transaction!.to.toLowerCase()).toBe(CONTRACT_ADDRESS);
    expect(BigInt(transaction!.value)).toBe(200_000_000_000_000n);
    const decoded = decodeFunctionData({ abi: CHAINJUMP_ABI, data: transaction!.data });
    expect(decoded.functionName).toBe("createIntent");
    expect(decoded.args[1]).toBe(minimum);
    expect(simulations).toBe(1);
  },
);

test("blocks sub-piconero quotes and recovers when increased", async ({ page }) => {
  await blockExternalRequests(page);
  await installMetaMaskStub(page);
  await mockEthereumForMaximumBalance(page);
  await mockKucoinMarket(page);
  await mockMoneroNetwork(page);
  await openSwap(page);
  await page.getByRole("banner").getByRole("button", { name: "Connect wallet" }).click();
  await page.getByRole("textbox", { name: "Monero recipient" }).fill(
    "8AW7SotwFrqfAKnibspuuhfowW4g3asvpQvdrTmPcpNr2GmXPtBBSxUPZQATAt8Vw2hiX9GDyxB4tMNgHjwt8qYsCeFDVvn",
  );
  await page.getByLabel("ETH to swap").fill("0.000000000000000001"); // Below one piconero after conversion.
  await expect(page.getByRole("alert")).toHaveText("Amount is too small to produce a positive XMR quote.");
  await expect(page.getByRole("button", { name: "Review swap", exact: true })).toBeDisabled();
  await expect(page.getByLabel("XMR received preview")).toHaveText("0");
  await expect(page.getByLabel("Minimum XMR received")).toHaveText("0");
  await page.getByLabel("ETH to swap").fill("0.0002");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Review swap", exact: true })).toBeEnabled();
});

for (const phase of ["review", "signing"]) test(`a service pause blocks a new intent before ${phase}`, async ({ page }) => {
  await blockExternalRequests(page);
  await installMetaMaskStub(page);
  await mockEthereumForMaximumBalance(page);
  await mockKucoinMarket(page);
  await mockMoneroNetwork(page);
  await openSwap(page);
  await page.getByRole("banner").getByRole("button", { name: "Connect wallet" }).click();
  await page.getByLabel("ETH to swap").fill("0.0001");
  await page.getByRole("textbox", { name: "Monero recipient" }).fill(
    "8AW7SotwFrqfAKnibspuuhfowW4g3asvpQvdrTmPcpNr2GmXPtBBSxUPZQATAt8Vw2hiX9GDyxB4tMNgHjwt8qYsCeFDVvn",
  );
  if (phase === "signing") {
    await page.getByRole("button", { name: "Review swap", exact: true }).click();
    await page.getByRole("dialog").getByRole("checkbox").check();
  }
  await page.route("**/api/health", (route) => route.fulfill({ contentType: "application/json",
    body: JSON.stringify({ healthy: true, swapsEnabled: false }) }));
  await page.getByRole("button", { name: phase === "review" ? "Review swap" : /Create intent/, exact: phase === "review" }).click();
  await expect(page.getByRole("alert")).toContainText("New swaps are paused");
  expect(await page.evaluate(() => (window as unknown as { walletTransactions: unknown[] }).walletTransactions)).toEqual([]);
});

test("connects an injected wallet without a hosted account service", async ({ page }) => {
  await blockExternalRequests(page);
  await installMetaMaskStub(page);
  await openSwap(page);

  await page.getByRole("button", { name: "Connect wallet" }).first().click();
  const walletButton = page.locator(".wallet-button");
  await expect(walletButton).toContainText("0x1111…1111");
  await expect(walletButton).toBeEnabled();
  await walletButton.click();
  await page.getByRole("menuitem", { name: "Disconnect" }).click();
  const connectButton = page.getByRole("banner").getByRole("button", { name: "Connect wallet" });
  await expect(connectButton).toBeVisible();

  await connectButton.click();
  await expect(walletButton).toContainText("0x1111…1111");
  await page.getByRole("navigation").getByRole("button", { name: "History" }).click();
  await expect(page.getByRole("heading", { name: "History", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Refresh" })).toBeVisible();
});

test("enforces the 2 XMR market-value limit before fees and slippage", async ({ page }) => {
  await blockExternalRequests(page);
  await installMetaMaskStub(page);
  await mockEthereumForMaximumBalance(page);
  await mockKucoinMarket(page);
  await mockMoneroNetwork(page);
  await openSwap(page);
  await page.getByRole("banner").getByRole("button", { name: "Connect wallet" }).click();
  await page.getByRole("textbox", { name: "Monero recipient" }).fill(
    "8AW7SotwFrqfAKnibspuuhfowW4g3asvpQvdrTmPcpNr2GmXPtBBSxUPZQATAt8Vw2hiX9GDyxB4tMNgHjwt8qYsCeFDVvn",
  );
  await page.getByLabel("ETH to swap").fill("0.404");
  await expect(page.getByLabel("XMR received preview")).toHaveText("1.9998");
  const review = page.getByRole("button", { name: "Review swap", exact: true });
  const limitError = page.getByText("Swaps are limited to 2 XMR at market price during testing. Reduce the ETH amount.");
  await expect(limitError).toBeVisible();
  await expect(review).toBeDisabled();
  await page.getByLabel("ETH to swap").fill("0.5");
  await page.getByRole("button", { name: "Swap settings" }).click();
  await page.getByLabel("Custom slippage").fill("50");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByLabel("Minimum XMR received")).toHaveText("1.25");
  await expect(review).toBeDisabled();
  await page.getByLabel("ETH to swap").fill("0.4");
  await expect(review).toBeEnabled();
  await page.getByRole("button", { name: "Swap settings" }).click();
  await page.getByLabel("Custom slippage").fill("0");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByLabel("XMR received preview")).toHaveText("1.98");
  await expect(page.getByLabel("Minimum XMR received")).toHaveText("2");
  await expect(review).toBeEnabled();
  await page.getByLabel("ETH to swap").fill("0.400000000000000001");
  await expect(limitError).toBeVisible();
  await expect(review).toBeDisabled();
  await page.getByLabel("ETH to swap").fill("0.4");
  await expect(limitError).toHaveCount(0);
  await expect(review).toBeEnabled();
});

for (const phase of ["review", "signing"]) test(`rechecks the 2 XMR limit against a fresh quote before ${phase}`, async ({ page }) => {
  await blockExternalRequests(page);
  await installMetaMaskStub(page);
  await mockEthereumForMaximumBalance(page);
  let ethPrice = "2500";
  await mockKucoinMarket(page, [], () => ethPrice);
  await mockMoneroNetwork(page);
  await openSwap(page);
  await page.getByRole("banner").getByRole("button", { name: "Connect wallet" }).click();
  await page.getByLabel("ETH to swap").fill("0.4");
  await page.getByRole("textbox", { name: "Monero recipient" }).fill(
    "8AW7SotwFrqfAKnibspuuhfowW4g3asvpQvdrTmPcpNr2GmXPtBBSxUPZQATAt8Vw2hiX9GDyxB4tMNgHjwt8qYsCeFDVvn",
  );
  if (phase === "signing") {
    await page.getByRole("button", { name: "Review swap", exact: true }).click();
    await page.getByRole("dialog").getByRole("checkbox").check();
  }
  ethPrice = "3000";
  await page.getByRole("button", { name: phase === "review" ? "Review swap" : /Create intent/, exact: phase === "review" }).click();
  await expect(page.getByText("Swaps are limited to 2 XMR at market price during testing. Reduce the ETH amount.").first()).toBeVisible();
  if (phase === "review") await expect(page.getByRole("dialog")).toHaveCount(0);
  else await expect(page.getByRole("dialog").getByRole("alert")).toContainText("limited to 2 XMR");
  expect(await page.evaluate(() => (window as unknown as { walletTransactions: unknown[] }).walletTransactions)).toEqual([]);
});

test("uses the connected balance minus twice the create-intent gas estimate", async ({ page }) => {
  await installMetaMaskStub(page);
  await mockEthereumForMaximumBalance(page);
  await mockKucoinMarket(page, [], () => "2.5");
  let balance = 10n ** 17n;
  let balanceReads = 0;
  await page.route("**/api/rpc", async (route) => {
    const body = route.request().postDataJSON();
    if (body.method !== "eth_getBalance") return route.fallback();
    balanceReads++;
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ jsonrpc: "2.0", id: body.id, result: toHex(balance) }) });
  });
  await openSwap(page);

  await page.getByRole("button", { name: "Connect wallet" }).first().click();
  const maximumButton = page.getByRole("button", { name: "Use maximum balance" });
  await expect(maximumButton).toHaveText("Balance 0.1");
  const initialReads = balanceReads;
  balance = 2n * 10n ** 17n; // An external transfer is not in Chainjump's event index.
  await maximumButton.click();
  await expect(page.getByLabel("ETH to swap")).toHaveValue("0.198");
  expect(balanceReads).toBe(initialReads + 1);
  balance = 3n * 10n ** 17n;
  await maximumButton.click();
  await expect(page.getByLabel("ETH to swap")).toHaveValue("0.298");
  expect(balanceReads).toBe(initialReads + 2);
});

test("caps the balance button at 2 XMR market value independently of slippage", async ({ page }) => {
  await blockExternalRequests(page);
  await installMetaMaskStub(page);
  await mockEthereumForMaximumBalance(page);
  await mockKucoinMarket(page);
  await openSwap(page);
  await page.getByRole("banner").getByRole("button", { name: "Connect wallet" }).click();
  await page.getByRole("button", { name: "Use maximum balance" }).click();
  await expect(page.getByLabel("ETH to swap")).toHaveValue("0.4");
  await expect(page.getByLabel("XMR received preview")).toHaveText("1.98");
  await expect(page.getByLabel("Minimum XMR received")).toHaveText("1.97");
  await expect(page.getByText("Swaps are limited to 2 XMR at market price during testing. Reduce the ETH amount.")).toHaveCount(0);
  await page.getByRole("button", { name: "Swap settings" }).click();
  await page.getByLabel("Custom slippage").fill("0");
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Use maximum balance" }).click();
  await expect(page.getByLabel("ETH to swap")).toHaveValue("0.4");
  await expect(page.getByLabel("Minimum XMR received")).toHaveText("2");
  await expect(page.getByLabel("XMR received preview")).toHaveText("1.98");
  await expect(page.getByText("Swaps are limited to 2 XMR at market price during testing. Reduce the ETH amount.")).toHaveCount(0);
});

test("history refreshes quietly after the first load and reads only the event index", async ({ page }) => {
  const clockStart = new Date("2026-09-15T00:00:00Z");
  await page.clock.install({ time: clockStart });
  await page.clock.pauseAt(new Date(clockStart.getTime() + 1000));
  await blockExternalRequests(page);
  await installMetaMaskStub(page);
  let historyReads = 0;
  let balanceReads = 0;
  let releaseHistory!: () => void;
  let delayNextHistory = false;
  await mockIndexedHistory(page, () => {
    historyReads++;
    if (historyReads <= 2 || delayNextHistory) {
      delayNextHistory = false;
      return new Promise<void>((resolve) => { releaseHistory = resolve; });
    }
  });
  await page.route("**/api/rpc", async (route) => {
    const body = route.request().postDataJSON();
    expect(body.method).toBe("eth_getBalance");
    balanceReads++;
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ jsonrpc: "2.0", id: body.id, result: toHex(10n ** 18n) }) });
  });
  await page.goto("/#history");
  await page.getByRole("banner").getByRole("button", { name: "Connect wallet" }).click();
  const loadingPrompt = page.getByText("Loading indexed Chainjump history…");
  await expect(loadingPrompt).toBeVisible();
  await expect.poll(() => historyReads).toBe(1);
  releaseHistory();
  await expect(page.getByText(/History synchronized/)).toBeVisible();
  await expect(page.getByText("No intents from this wallet")).toBeVisible();
  await expect(page.locator(".index-status")).not.toContainText(/checked/i);
  expect(historyReads).toBe(1);
  expect(balanceReads).toBe(0);
  const beforePolling = historyReads;
  await page.clock.runFor(3_001);
  await expect.poll(() => historyReads).toBe(beforePolling + 1);
  // The empty result is loaded data, so a slow refresh must not replace it.
  await expect(loadingPrompt).toHaveCount(0);
  await expect(page.getByText("No intents from this wallet")).toBeVisible();
  await expect(page.getByRole("button", { name: "Refresh", exact: true }).locator("svg")).toHaveCSS("animation-name", "none");
  releaseHistory();
  await page.clock.runFor(6_000);
  await expect.poll(() => historyReads).toBe(beforePolling + 3);
  const beforeFocus = historyReads;
  await page.evaluate(() => {
    window.dispatchEvent(new Event("focus"));
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(() => historyReads).toBeGreaterThanOrEqual(beforeFocus + 2);
  const beforeManual = historyReads;
  const refreshButton = page.getByRole("button", { name: "Refresh", exact: true });
  await refreshButton.click();
  await expect.poll(() => historyReads).toBeGreaterThan(beforeManual);
  await expect(refreshButton).toBeDisabled();
  await expect(refreshButton.locator("svg")).toHaveCSS("animation-name", "spin");
  await expect(loadingPrompt).toHaveCount(0);
  await expect(page.getByText("No intents from this wallet")).toBeVisible();
  await page.clock.runFor(399);
  await expect(refreshButton).toBeDisabled();
  await page.clock.runFor(1);
  await expect(refreshButton).toBeEnabled();
  await expect(refreshButton.locator("svg")).toHaveCSS("animation-name", "none");

  // A completed automatic poll must not stop feedback for a slow manual request.
  delayNextHistory = true;
  const beforeSlowManual = historyReads;
  await refreshButton.click();
  await expect.poll(() => historyReads).toBe(beforeSlowManual + 1);
  await page.clock.runFor(3_001);
  await expect.poll(() => historyReads).toBeGreaterThan(beforeSlowManual + 1);
  await expect(refreshButton).toBeDisabled();
  await expect(refreshButton.locator("svg")).toHaveCSS("animation-name", "spin");
  await expect(loadingPrompt).toHaveCount(0);
  await expect(page.getByText("No intents from this wallet")).toBeVisible();
  releaseHistory();
  await expect(refreshButton).toBeEnabled();
  await expect(refreshButton.locator("svg")).toHaveCSS("animation-name", "none");
  expect(balanceReads).toBe(0);

  await page.getByRole("navigation").getByRole("button", { name: "Swap", exact: true }).click();
  await continueThroughTestingNotice(page);
  await expect(page.getByRole("button", { name: "Use maximum balance" })).toHaveText("Balance 1");
  const afterOpeningSwap = balanceReads;
  await page.clock.runFor(36_001);
  expect(balanceReads).toBe(afterOpeningSwap); // No independent balance polling timer.
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect.poll(() => balanceReads).toBe(afterOpeningSwap + 1);
  await page.getByRole("navigation").getByRole("button", { name: "History", exact: true }).click();
  const beforeReturning = balanceReads;
  await page.clock.runFor(24_001);
  expect(balanceReads).toBe(beforeReturning);
  await page.getByRole("navigation").getByRole("button", { name: "Swap", exact: true }).click();
  await expect.poll(() => balanceReads).toBe(beforeReturning + 1);
});

test("Monero observations and quote polling run only on Swap, with fresh reads for each review", async ({ page }) => {
  await page.clock.install();
  await blockExternalRequests(page);
  await installMetaMaskStub(page);
  await mockEthereumForMaximumBalance(page);
  const quoteRequests: string[] = [];
  let moneroRequests = 0;
  await mockKucoinMarket(page, quoteRequests);
  await mockMoneroNetwork(page, () => { moneroRequests++; });
  await page.goto("/#history");
  await page.getByRole("banner").getByRole("button", { name: "Connect wallet" }).click();
  await expect(page.getByText(/History synchronized/)).toBeVisible();
  await page.clock.runFor(60_001);
  expect(quoteRequests).toHaveLength(0);
  expect(moneroRequests).toBe(0);

  const navigation = page.getByRole("navigation");
  await navigation.getByRole("button", { name: "Swap", exact: true }).click();
  await continueThroughTestingNotice(page);
  await expect(page.getByText("KuCoin market · 1 ETH = 5 XMR")).toBeVisible();
  await expect.poll(() => moneroRequests).toBe(MONERO_NODES.length);
  expect(quoteRequests).toHaveLength(1);
  await page.clock.runFor(30_001);
  await expect.poll(() => quoteRequests.length).toBe(2);
  expect(moneroRequests).toBe(MONERO_NODES.length);

  await navigation.getByRole("button", { name: "History", exact: true }).click();
  await page.clock.runFor(60_001);
  expect(quoteRequests).toHaveLength(2);
  expect(moneroRequests).toBe(MONERO_NODES.length);

  await navigation.getByRole("button", { name: "Swap", exact: true }).click();
  await expect.poll(() => quoteRequests.length).toBe(3);
  await expect.poll(() => moneroRequests).toBe(MONERO_NODES.length * 2);
  await page.getByLabel("ETH to swap").fill("0.0001");
  await page.getByRole("textbox", { name: "Monero recipient" }).fill(
    "8AW7SotwFrqfAKnibspuuhfowW4g3asvpQvdrTmPcpNr2GmXPtBBSxUPZQATAt8Vw2hiX9GDyxB4tMNgHjwt8qYsCeFDVvn",
  );
  for (const reviewNumber of [1, 2]) {
    await page.getByRole("button", { name: "Review swap", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(quoteRequests).toHaveLength(3 + reviewNumber);
    expect(moneroRequests).toBe(MONERO_NODES.length * (2 + reviewNumber));
    await page.getByRole("button", { name: "Close review" }).click();
  }
});

test("history changes wallets and networks once, ignoring the previous wallet's late response", async ({ page }) => {
  await page.clock.install();
  await blockExternalRequests(page);
  await installMetaMaskStub(page);
  const secondAccount = "0x2222222222222222222222222222222222222222";
  const historyReads: string[] = [];
  let releaseFirst!: () => void;
  const firstResponse = new Promise<void>((resolve) => { releaseFirst = resolve; });
  await page.route("**/api/history?*", async (route) => {
    const user = new URL(route.request().url()).searchParams.get("user")!;
    historyReads.push(user);
    if (user === TEST_ACCOUNT) await firstResponse;
    await route.fulfill({ json: { chainId: 1, contract: CONTRACT_ADDRESS, deploymentBlock: String(CONTRACT_DEPLOYMENT_BLOCK), user,
      blockNumber: String(CONTRACT_DEPLOYMENT_BLOCK + (user === TEST_ACCOUNT ? 5n : 8n)), blockHash: toHex(1n, { size: 32 }),
      blockTimestamp: Math.floor(Date.now() / 1000),
      indexedAt: Date.now(), stale: false, swaps: [], nextCursor: null } });
  });
  await page.goto("/#history");
  await page.getByRole("banner").getByRole("button", { name: "Connect wallet" }).click();
  await expect.poll(() => historyReads).toEqual([TEST_ACCOUNT]);
  await emitWalletEvent(page, "accountsChanged", [secondAccount]);
  const secondBlockLabel = `block ${Number(CONTRACT_DEPLOYMENT_BLOCK + 8n).toLocaleString("en-US")}`;
  await expect(page.locator(".index-status")).toContainText(secondBlockLabel);
  expect(historyReads).toEqual([TEST_ACCOUNT, secondAccount]);
  const lateResponse = page.waitForResponse((response) => response.url().includes(`/api/history?user=${TEST_ACCOUNT}`));
  releaseFirst();
  await (await lateResponse).finished();
  await page.clock.runFor(32);
  await expect(page.locator(".index-status")).toContainText(secondBlockLabel);
  await emitWalletEvent(page, "chainChanged", "0xa");
  await expect(page.locator(".index-status")).toHaveCount(0);
  expect(historyReads).toHaveLength(2);
  await emitWalletEvent(page, "chainChanged", "0x1");
  await expect(page.locator(".index-status")).toContainText(secondBlockLabel);
  expect(historyReads).toEqual([TEST_ACCOUNT, secondAccount, secondAccount]);
  await emitWalletEvent(page, "accountsChanged", []);
  await expect(page.getByText("Connect to see your history")).toBeVisible();
  await expect(page.locator(".index-status")).toHaveCount(0);
  expect(historyReads).toHaveLength(3);
});

test("balance refreshes follow wallet changes and ignore late replies from a previous account", async ({ page }) => {
  const secondAccount = "0x2222222222222222222222222222222222222222";
  await blockExternalRequests(page);
  await installMetaMaskStub(page);
  await mockIndexedHistory(page);
  let releaseFirst!: () => void;
  const firstReply = new Promise<void>((resolve) => { releaseFirst = resolve; });
  const reads: string[] = [];
  await page.route("**/api/rpc", async (route) => {
    const body = route.request().postDataJSON();
    expect(body.method).toBe("eth_getBalance");
    const account = body.params[0].toLowerCase();
    reads.push(account);
    if (account === TEST_ACCOUNT) await firstReply;
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ jsonrpc: "2.0", id: body.id,
      result: toHex((account === TEST_ACCOUNT ? 1n : 2n) * 10n ** 18n) }) });
  });
  await openSwap(page);
  await page.getByRole("banner").getByRole("button", { name: "Connect wallet" }).click();
  await expect.poll(() => reads.length).toBe(1);
  await emitWalletEvent(page, "accountsChanged", [secondAccount]);
  const maximumButton = page.getByRole("button", { name: "Use maximum balance" });
  await expect(maximumButton).toHaveText("Balance 2");
  const oldReply = page.waitForResponse((response) => response.url().endsWith("/api/rpc") &&
    response.request().postDataJSON().params[0].toLowerCase() === TEST_ACCOUNT);
  releaseFirst();
  await (await oldReply).finished();
  await expect(maximumButton).toHaveText("Balance 2");
  expect(reads).toEqual([TEST_ACCOUNT, secondAccount]);

  await emitWalletEvent(page, "chainChanged", "0xa");
  await expect(maximumButton).toHaveCount(0);
  expect(reads).toHaveLength(2);
  await emitWalletEvent(page, "chainChanged", "0x1");
  await expect(maximumButton).toHaveText("Balance 2");
  expect(reads).toHaveLength(3);
  await emitWalletEvent(page, "accountsChanged", []);
  await expect(maximumButton).toHaveCount(0);
  expect(reads).toHaveLength(3);
  await emitWalletEvent(page, "accountsChanged", [secondAccount]);
  await expect(maximumButton).toHaveText("Balance 2");
  expect(reads).toHaveLength(4);
});

test("keeps the complete interface inside a narrow mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await blockExternalRequests(page);
  await openSwap(page);

  const dimensions = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  expect(dimensions.scrollWidth).toBe(dimensions.clientWidth);

  const card = await page.locator(".intent-card").boundingBox();
  expect(card).not.toBeNull();
  expect(card?.x).toBeGreaterThanOrEqual(0);
  expect((card?.x ?? 0) + (card?.width ?? 0)).toBeLessThanOrEqual(390);
  await expect(page.getByRole("navigation").getByRole("link", { name: /Docs/ })).toBeVisible();
});

test("does not show the no-JavaScript fallback before the application loads", async ({ page }) => {
  await page.route("**/assets/*.js", (route) => route.abort("blockedbyclient"));
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "JavaScript is disabled" })).toHaveCount(0);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("renders a useful static shell instead of a blank page", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "JavaScript is disabled" })).toBeVisible();
    await expect(page.locator(".noscript-card p")).toHaveText(
      "JavaScript is required to use the frontend. If you do not wish to use JavaScript, you can swap directly on-chain. Read the docs.",
    );
    const docsLink = page.locator(".noscript-card").getByRole("link", { name: "Read the docs." });
    await expect(docsLink).toHaveAttribute("href", "https://docs.chainjump.org");
  });
});

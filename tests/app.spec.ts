import { expect, test, type Page } from "@playwright/test";
import { encodeFunctionResult, encodeEventTopics, multicall3Abi, toHex } from "viem";
import { CONTRACT_ADDRESS, CONTRACT_DEPLOYMENT_BLOCK, CHAINJUMP_ABI } from "../src/lib/contract";

const TEST_ACCOUNT = "0x1111111111111111111111111111111111111111";

async function blockExternalRequests(page: Page) {
  await page.route(/^https:\/\//, (route) => route.abort("blockedbyclient"));
  await page.route("**/api/rpc", (route) => route.abort("blockedbyclient"));
  await page.route("**/api/history?*", (route) => route.abort("blockedbyclient"));
}

async function installMetaMaskStub(page: Page) {
  await page.addInitScript((account) => {
    let connected = false;
    const listeners = new Map<string, (...parameters: unknown[]) => void>();
    const provider = {
      isMetaMask: true,
      request: async ({ method }: { method: string }) => {
        if (method === "eth_accounts") return connected ? [account] : [];
        if (method === "eth_requestAccounts") {
          connected = true;
          return [account];
        }
        if (method === "eth_chainId") return "0x1";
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
    };
    Object.defineProperty(window, "ethereum", { value: provider, configurable: true });
  }, TEST_ACCOUNT);
}

async function mockKucoinMarket(page: Page, requests: string[] = []) {
  await page.route("**/api/kucoin/**", async (route) => {
    requests.push(new URL(route.request().url()).pathname);
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        source: "KuCoin",
        ethUsdt: "2500",
        xmrUsdt: "500",
        marketTimestamp: Date.now(),
        cachedAt: Date.now(),
      }),
    });
  });
  await page.route(/^https:\/\//, (route) => route.abort("blockedbyclient"));
}

async function mockEthereumForMaximumBalance(page: Page) {
  const rpcHosts = new Set([
    "eth.drpc.org",
    "rpc.mevblocker.io",
    "mainnet.gateway.tenderly.co",
  ]);
  await page.route(/^(https:\/\/|http:\/\/[^/]+\/api\/rpc)/, async (route) => {
    if (new URL(route.request().url()).pathname !== "/api/rpc" && !rpcHosts.has(new URL(route.request().url()).hostname)) {
      await route.abort("blockedbyclient");
      return;
    }

    type RpcRequest = { id: number; method: string; params?: unknown[] };
    const payload = JSON.parse(route.request().postData() ?? "{}") as
      | RpcRequest
      | RpcRequest[];
    const respond = ({ id, method, params }: RpcRequest) => {
      const results: Record<string, unknown> = {
        eth_blockNumber: "0x18b18bc",
        eth_call: "0x",
        eth_chainId: "0x1",
        eth_estimateGas: "0x186a0",
        eth_gasPrice: "0x2540be400",
        eth_getBalance: "0xde0b6b3a7640000",
        eth_getBlockByNumber: {
          number: "0x18b18bc",
          hash: `0x${"11".repeat(32)}`,
          timestamp: toHex(Math.floor(Date.now() / 1_000)),
          transactions: [],
        },
        eth_getCode: "0x",
        eth_getLogs: [],
      };
      const isBalanceMulticall =
        method === "eth_call" && JSON.stringify(params).includes("4d2301cc");
      const result = isBalanceMulticall
        ? encodeFunctionResult({
            abi: multicall3Abi,
            functionName: "aggregate3",
            result: [{
              success: true,
              returnData: toHex(1_000_000_000_000_000_000n, { size: 32 }),
            }],
          })
        : results[method] ?? "0x";
      return { jsonrpc: "2.0", id, result };
    };
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify(Array.isArray(payload) ? payload.map(respond) : respond(payload)),
    });
  });
  await page.route("**/api/history?*", async (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify({
    chainId: 1, contract: CONTRACT_ADDRESS, deploymentBlock: String(CONTRACT_DEPLOYMENT_BLOCK), user: TEST_ACCOUNT,
    blockNumber: String(CONTRACT_DEPLOYMENT_BLOCK + 5n), blockHash: toHex(1n, { size: 32 }),
    blockTimestamp: Math.floor(Date.now() / 1000), finalizedBlockNumber: String(CONTRACT_DEPLOYMENT_BLOCK),
    indexedAt: Date.now(), stale: false, swaps: [], nextCursor: null,
  }) }));
}

test("refund tracking survives reload and wallet disconnection without a second signature", async ({ page }) => {
  const hash = toHex(31n, { size: 32 });
  const swapId = toHex(32n, { size: 32 });
  const blockNumber = CONTRACT_DEPLOYMENT_BLOCK + 50n;
  const blockHash = toHex(blockNumber, { size: 32 });
  let mined = false;
  let receiptReads = 0;
  await blockExternalRequests(page);
  await page.addInitScript(({ account, hash }) => {
    let connected = false;
    const state = window as unknown as { ethereum: unknown; signatureRequests: number };
    state.signatureRequests = 0;
    state.ethereum = { isMetaMask: true, on() {}, removeListener() {}, request: async ({ method }: { method: string }) => {
      if (method === "eth_accounts") return connected ? [account] : [];
      if (method === "eth_requestAccounts") { connected = true; return [account]; }
      if (method === "eth_chainId") return "0x1";
      if (method === "eth_sendTransaction") { state.signatureRequests++; return hash; }
      throw new Error(`Unexpected wallet request: ${method}`);
    } };
  }, { account: TEST_ACCOUNT, hash });
  await page.route("**/api/history?*", async (route) => {
    const now = Math.floor(Date.now() / 1000);
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ chainId: 1, contract: CONTRACT_ADDRESS,
      deploymentBlock: String(CONTRACT_DEPLOYMENT_BLOCK), user: TEST_ACCOUNT, blockNumber: String(blockNumber), blockHash,
      blockTimestamp: now, finalizedBlockNumber: String(CONTRACT_DEPLOYMENT_BLOCK), indexedAt: Date.now(), stale: false,
      nextCursor: null, swaps: [{ swapId, user: TEST_ACCOUNT, recipientAddress: "4".repeat(95), ethPrincipal: "1000000000000000",
        minimumXmrAmount: "1", minimumPaymentHeight: "1", randomxDifficulty: "1", auctionEndTimestamp: now - 60,
        deadlineTimestamp: now + 3540, events: [{ kind: "created", transactionHash: toHex(30n, { size: 32 }),
          blockNumber: String(CONTRACT_DEPLOYMENT_BLOCK), logIndex: 0, timestamp: now - 121 },
        ...(mined ? [{ kind: "expired", transactionHash: hash, blockNumber: String(blockNumber), logIndex: 0, timestamp: now }] : [])] }] }) });
  });
  await page.route("**/api/rpc", async (route) => {
    const body = route.request().postDataJSON();
    let result: unknown = "0x0";
    if (body.method === "eth_call") result = "0x";
    else if (body.method === "eth_chainId") result = "0x1";
    else if (body.method === "eth_getBalance") result = toHex(10n ** 18n);
    else if (body.method === "eth_blockNumber") result = toHex(blockNumber);
    else if (body.method === "eth_getTransactionCount") result = "0x7";
    else if (body.method === "eth_getTransactionByHash") result = { hash, from: TEST_ACCOUNT, to: CONTRACT_ADDRESS, nonce: "0x7", type: "0x2" };
    else if (body.method === "eth_getBlockByNumber") result = { number: toHex(blockNumber), hash: blockHash, timestamp: toHex(Math.floor(Date.now() / 1000)), transactions: [] };
    else if (body.method === "eth_getTransactionReceipt") {
      receiptReads++;
      result = mined ? { transactionHash: hash, blockHash, blockNumber: toHex(blockNumber), from: TEST_ACCOUNT, to: CONTRACT_ADDRESS,
        transactionIndex: "0x0", status: "0x1", type: "0x2", cumulativeGasUsed: "0x5208", gasUsed: "0x5208", effectiveGasPrice: "0x1",
        logsBloom: "0x", contractAddress: null, logs: [{ address: CONTRACT_ADDRESS, transactionHash: hash, transactionIndex: "0x0",
          blockHash, blockNumber: toHex(blockNumber), logIndex: "0x0", removed: false, data: "0x",
          topics: encodeEventTopics({ abi: CHAINJUMP_ABI, eventName: "SwapExpired", args: { swapId } }) }] } : null;
    }
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ jsonrpc: "2.0", id: body.id, result }) });
  });
  await page.goto("/#history");
  await page.getByRole("banner").getByRole("button", { name: "Connect wallet" }).click();
  await page.getByRole("button", { name: "Claim refund" }).click();
  await expect(page.getByText("Refund submitted", { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("chainjump.pending.v1") ?? "{}").transactions?.[0]?.nonce)).toBe(7);
  await expect.poll(() => page.evaluate(() => (window as unknown as { signatureRequests: number }).signatureRequests)).toBe(1);
  const before = receiptReads;
  await page.reload();
  await expect(page.getByRole("banner").getByRole("button", { name: "Connect wallet" })).toBeVisible();
  await expect(page.getByText(/1 transaction awaiting confirmation/)).toBeVisible();
  await expect.poll(() => receiptReads).toBeGreaterThan(before);
  mined = true;
  await page.getByRole("button", { name: "Check again" }).click();
  await expect(page.getByText("Escrow refunded", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { signatureRequests: number }).signatureRequests)).toBe(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("chainjump.pending.v1") ?? "{}").transactions)).toEqual([]);
});

test("renders only the tabbed swap widget and docs prompt when upstreams are unavailable", async ({ page }) => {
  await blockExternalRequests(page);
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Swap", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation").getByRole("button", { name: "Swap" })).toBeVisible();
  await expect(page.getByRole("navigation").getByRole("button", { name: "History" })).toBeVisible();
  await expect(page.getByRole("navigation").getByRole("link", { name: /Docs/ })).toBeVisible();
  const benefits = page.getByRole("region", { name: "Why Chainjump" });
  await expect(benefits.getByRole("heading", { name: "Decentralized" })).toBeVisible();
  await expect(benefits.getByText("Swaps occur entirely on-chain and are enforced by smart contracts.")).toBeVisible();
  await expect(benefits.getByRole("heading", { name: "Fast and free" })).toBeVisible();
  await expect(benefits.getByText("Receive XMR in under two minutes with zero protocol fees")).toBeVisible();
  await expect(benefits.getByRole("heading", { name: "No freezes" })).toBeVisible();
  await expect(benefits.getByText("Architecturally impossible for your funds to be held hostage")).toBeVisible();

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
  await expect(docsPrompt.getByRole("link", { name: /GitHub/ })).toHaveAttribute("href", "https://github.com/chainjumper");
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

test("calculates the minimum XMR from KuCoin prices and the selected slippage", async ({ page }) => {
  const kucoinRequests: string[] = [];
  await mockKucoinMarket(page, kucoinRequests);
  await page.goto("/");

  await expect(page.getByText("KuCoin market · 1 ETH = 5 XMR")).toBeVisible();
  expect(kucoinRequests).toEqual(["/api/kucoin/quote"]);
  await page.getByLabel("ETH to swap").fill(".5");
  await expect(page.getByLabel("XMR received preview")).toHaveText("2.475");
  await expect(page.getByLabel("Minimum XMR received")).toHaveText("2.4625");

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
});

test("connects an injected wallet without a hosted account service", async ({ page }) => {
  await blockExternalRequests(page);
  await installMetaMaskStub(page);
  await page.goto("/");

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

test("uses the connected balance minus twice the create-intent gas estimate", async ({ page }) => {
  await installMetaMaskStub(page);
  await mockEthereumForMaximumBalance(page);
  await page.goto("/");

  await page.getByRole("button", { name: "Connect wallet" }).first().click();
  const maximumButton = page.getByRole("button", { name: "Use maximum balance" });
  await expect(maximumButton).toHaveText("Balance 1");
  await maximumButton.click();
  await expect(page.getByLabel("ETH to swap")).toHaveValue("0.998");
});

test("keeps the complete interface inside a narrow mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await blockExternalRequests(page);
  await page.goto("/");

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

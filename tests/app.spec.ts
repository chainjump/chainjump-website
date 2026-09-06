import { expect, test, type Page } from "@playwright/test";
import { encodeFunctionResult, multicall3Abi, toHex } from "viem";

const TEST_ACCOUNT = "0x1111111111111111111111111111111111111111";

async function blockExternalRequests(page: Page) {
  await page.route(/^https:\/\//, (route) => route.abort("blockedbyclient"));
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
  await page.route(/^https:\/\//, async (route) => {
    if (!rpcHosts.has(new URL(route.request().url()).hostname)) {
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
}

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

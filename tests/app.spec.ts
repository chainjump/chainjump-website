import { expect, test, type Page } from "@playwright/test";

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
        throw new Error(`Unexpected wallet method: ${method}`);
      },
      on: (event: string, listener: (...parameters: unknown[]) => void) => listeners.set(event, listener),
      removeListener: (event: string) => listeners.delete(event),
    };
    Object.defineProperty(window, "ethereum", { value: provider, configurable: true });
  }, TEST_ACCOUNT);
}

async function mockKucoinMarket(page: Page) {
  await page.route("https://api.coingecko.com/api/v3/exchanges/kucoin/tickers**", async (route) => {
    const lastFetch = new Date().toISOString();
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        name: "KuCoin",
        tickers: [
          {
            base: "ETH",
            target: "USDT",
            last: 2500,
            last_fetch_at: lastFetch,
            is_anomaly: false,
            is_stale: false,
            market: { identifier: "kucoin" },
          },
          {
            base: "XMR",
            target: "USDT",
            last: 500,
            last_fetch_at: lastFetch,
            is_anomaly: false,
            is_stale: false,
            market: { identifier: "kucoin" },
          },
        ],
      }),
    });
  });
  await page.route(/^https:\/\/(?!api\.coingecko\.com\/)/, (route) => route.abort("blockedbyclient"));
}

test("renders only the tabbed swap widget and docs prompt when upstreams are unavailable", async ({ page }) => {
  await blockExternalRequests(page);
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Swap privately" })).toBeVisible();
  await expect(page.getByRole("navigation").getByRole("button", { name: "Swap" })).toBeVisible();
  await expect(page.getByRole("navigation").getByRole("button", { name: "History" })).toBeVisible();
  await expect(page.getByRole("navigation").getByRole("link", { name: /Docs/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Understand how Chainjump works." })).toBeVisible();
  await expect(page.getByLabel("Minimum XMR received")).toHaveJSProperty("tagName", "OUTPUT");
  await expect(page.getByText("From open rails", { exact: false })).toHaveCount(0);

  await page.getByRole("button", { name: "Swap settings" }).click();
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
  await expect(page.getByText("Maximum slippage")).toBeVisible();
  await expect(page.getByText("Settlement time")).toBeVisible();
  await expect(page.getByText("RandomX difficulty")).toBeVisible();
});

test("calculates the minimum XMR from KuCoin prices and the selected slippage", async ({ page }) => {
  await mockKucoinMarket(page);
  await page.goto("/");

  await expect(page.getByText("KuCoin market · 1 ETH = 5 XMR")).toBeVisible();
  await page.getByLabel("ETH to swap").fill("1");
  await expect(page.getByLabel("Minimum XMR received")).toHaveText("4.95");

  await page.getByRole("button", { name: "Swap settings" }).click();
  await page.getByRole("button", { name: "2%" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByLabel("Minimum XMR received")).toHaveText("4.9");
});

test("connects an injected wallet without a hosted account service", async ({ page }) => {
  await blockExternalRequests(page);
  await installMetaMaskStub(page);
  await page.goto("/");

  await page.getByRole("button", { name: "Connect wallet" }).first().click();
  await expect(page.locator(".wallet-button")).toContainText("0x1111…1111");
  await page.getByRole("navigation").getByRole("button", { name: "History" }).click();
  await expect(page.getByRole("heading", { name: "History" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Refresh" })).toBeVisible();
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

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("renders a useful static shell instead of a blank page", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "JavaScript is disabled" })).toBeVisible();
    await expect(page.getByText("Enable JavaScript to load live KuCoin and Monero data", { exact: false })).toBeVisible();
    await expect(page.getByRole("link", { name: "Read the docs" })).toBeVisible();
  });
});

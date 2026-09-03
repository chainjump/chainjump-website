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
      on: (event: string, listener: (...parameters: unknown[]) => void) => {
        listeners.set(event, listener);
      },
      removeListener: (event: string) => {
        listeners.delete(event);
      },
    };
    Object.defineProperty(window, "ethereum", { value: provider, configurable: true });
  }, TEST_ACCOUNT);
}

test("renders the intent and history experiences when upstream RPCs are unavailable", async ({ page }) => {
  await blockExternalRequests(page);
  await page.goto("/");

  await expect(page.getByRole("heading", { name: /From open rails to private money/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Create an intent" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your swaps" })).toBeVisible();
  await expect(page.getByText("Proof-backed does not mean risk-free.")).toBeVisible();
});

test("connects an injected MetaMask provider without a hosted account service", async ({ page }) => {
  await blockExternalRequests(page);
  await installMetaMaskStub(page);
  await page.goto("/");

  await page.getByRole("button", { name: "Connect wallet" }).click();
  await expect(page.locator(".wallet-button")).toContainText("0x1111…1111");
  await expect(page.getByRole("button", { name: "Refresh", exact: true })).toBeVisible();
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

  await page.getByRole("button", { name: "Toggle navigation" }).click();
  await expect(page.getByRole("navigation").getByRole("link", { name: /Docs/ })).toBeVisible();
});

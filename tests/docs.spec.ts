import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import redirects from "../docs/redirects.mjs";

const snapshot = JSON.parse(readFileSync(new URL("../docs/source-snapshot.json", import.meta.url), "utf8"));

const nginx = readFileSync(new URL("../deploy/nginx/chainjump.conf", import.meta.url), "utf8");
const docsServer = nginx.split("root /srv/chainjump-website/build;").at(-1)!;
const csp = docsServer.match(/add_header Content-Security-Policy "([^"]+)" always;/)![1]
  .replace("$chainjump_https_policy", "upgrade-insecure-requests");

test.beforeEach(async ({ page }) => {
  // Exercise the built page's CSP together with the actual production header.
  await page.route("http://127.0.0.1:4174/**", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), "content-security-policy": csp } });
  });
  await page.route(/^https:\/\//, (route) => route.abort("blockedbyclient"));
  await page.addInitScript(() => {
    const violations: string[] = [];
    Object.defineProperty(window, "docsPolicyViolations", { value: violations });
    document.addEventListener("securitypolicyviolation", (event) => {
      violations.push(`${event.violatedDirective}: ${event.blockedURI}`);
    });
  });
});

test.afterEach(async ({ page }) => {
  // Finish pending CSP-header rewrites before the browser context disposes their responses.
  await page.unrouteAll({ behavior: "wait" });
  const violations = await page.evaluate(() =>
    (window as unknown as { docsPolicyViolations?: string[] }).docsPolicyViolations ?? []);
  expect(violations).toEqual([]);
});

test("search works from the keyboard under the production security policy", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Search", exact: true })).toBeEnabled();
  await page.keyboard.press("Control+k");
  const search = page.getByRole("dialog", { name: "Search" });
  await expect(search).toBeVisible();
  await search.getByRole("textbox", { name: "Search", exact: true }).fill("configuration");
  const result = search.getByRole("link", { name: "Solver configuration", exact: true }).first();
  await expect(result).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(search).not.toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(search).toBeVisible();
  await search.getByRole("textbox", { name: "Search", exact: true }).fill("configuration");
  await result.click();
  await expect(page.getByRole("heading", { level: 1, name: "Solver configuration" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Search" })).not.toBeVisible();
});

for (const width of [320, 390, 768]) {
  test(`mobile navigation works at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Chainjump", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Chainjump documentation home" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const menu = page.getByRole("button", { name: "Menu", exact: true });
    await menu.click();
    await expect(page.locator("#starlight__sidebar:popover-open")).toBeVisible();
    const createSwap = page.locator(".sidebar-content").getByRole("link", { name: "Create a swap", exact: true });
    const guideGroup = await createSwap.evaluate((link) => {
      const group = link.closest("details")!;
      return {
        label: group.querySelector("summary")?.textContent?.trim(),
        links: Array.from(group.querySelectorAll("a"), (item) => item.textContent?.trim()),
      };
    });
    expect(guideGroup).toEqual({
      label: "User guides",
      links: ["Create a swap", "Swap on-chain", "Quotes and settings", "Tracking and refunds", "Troubleshooting"],
    });
    await createSwap.click();
    await expect(page.locator("#starlight__sidebar:popover-open")).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1, name: "Create a swap" })).toBeVisible();
    await menu.click();
    await page.locator(".sidebar-content").getByRole("link", { name: "Swap on-chain", exact: true }).click();
    await expect(page.locator("#starlight__sidebar:popover-open")).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1, name: "Swap on-chain" })).toBeVisible();
    await menu.click();
    await page.getByRole("link", { name: "Introduction", exact: true }).click();
    await expect(page.locator("#starlight__sidebar:popover-open")).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1, name: "Chainjump", exact: true })).toBeVisible();
  });
}

test("the docs retain the application's light brand styling in dark OS mode", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.route("**/api/**", (route) => route.abort("blockedbyclient"));
  await page.goto("http://127.0.0.1:4173");
  const app = await page.evaluate(() => ({
    font: getComputedStyle(document.body).fontFamily,
    brand: getComputedStyle(document.querySelector(".brand")!).color,
    mark: getComputedStyle(document.querySelector(".brand-mark")!).backgroundColor,
    highlight: getComputedStyle(document.querySelector(".brand-mark")!).color,
  }));
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  expect(await page.evaluate(() => ({
    font: getComputedStyle(document.body).fontFamily,
    brand: getComputedStyle(document.querySelector(".brand")!).color,
    mark: getComputedStyle(document.querySelector(".brand-mark")!).backgroundColor,
    highlight: getComputedStyle(document.querySelector(".brand-mark")!).color,
  }))).toEqual(app);
});

test("unknown docs routes return a branded 404", async ({ page }) => {
  const response = await page.goto("/missing-documentation-page/");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "404" })).toBeVisible();
  await expect(page.locator("main [data-docs-ai-label]")).toHaveText("AI-generated");
  await page.getByRole("link", { name: "Chainjump documentation home" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Chainjump", exact: true })).toBeVisible();
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false, colorScheme: "dark" });

  test("documentation remains readable and navigable", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Chainjump", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Introduction", exact: true })).toBeVisible();
    await expect(page.locator(".docs-app-link")).toHaveAttribute("href", "https://chainjump.org");
    await expect(page.locator("body")).toHaveCSS("color", "rgb(20, 32, 28)");
    await page.setViewportSize({ width: 320, height: 844 });
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    await expect(page.getByRole("link", { name: "Introduction", exact: true })).toBeVisible();
  });

  test("each swap comparison value has the highlight for its property", async ({ page }) => {
    await page.goto("/");
    const table = page.getByRole("table", { name: "Swap comparison" });
    const favorableValues = {
      "Trustless?": ["Yes"],
      "Download required?": ["No"],
      "Swap time": ["1-2 minutes", "Instant"],
      "Protocol fees": ["0", "~0.1%"],
      "KYC?": ["No"],
      "Safety": ["Good"],
      "Free option problem?": ["No"],
    };
    for (const [property, favorable] of Object.entries(favorableValues)) {
      const row = table.getByRole("row").filter({ has: page.getByRole("rowheader", { name: property, exact: true }) });
      const cells = row.getByRole("cell");
      await expect(cells).toHaveCount(6);
      for (const cell of await cells.all()) {
        const rating = favorable.includes(await cell.innerText()) ? "Favorable" : "Unfavorable";
        await expect(cell).toHaveAccessibleDescription(rating);
      }
    }
    for (const [value, rating, fill, ink] of [
      ["Good", "Favorable", "rgb(189, 245, 215)", "rgb(15, 73, 52)"],
      ["Bad", "Unfavorable", "rgb(161, 43, 53)", "rgb(255, 255, 255)"],
    ]) {
      const cell = table.getByRole("cell", { name: value, exact: true }).first();
      const legend = table.locator("caption").getByText(rating, { exact: true });
      for (const sample of [cell, legend]) {
        await expect(sample).toHaveCSS("background-color", fill);
        await expect(sample).toHaveCSS("color", ink);
      }
    }
    await page.emulateMedia({ media: "print" });
    await expect(table.getByRole("cell", { name: "Bad", exact: true }).first()).toHaveCSS("color", "rgb(0, 0, 0)");
  });

  test("retired articles redirect to retained sections and leave the sidebar", async ({ page }) => {
    for (const [from, to] of Object.entries(redirects)) {
      await page.goto(`${from}#old-section`);
      await expect(page).toHaveURL(`http://127.0.0.1:4174${to}`);
      await expect(page.locator(`#${to.split("#")[1]}`)).toBeVisible();
      await expect(page.locator("main [data-docs-ai-label]")).toHaveText("AI-generated");
      for (const retired of Object.keys(redirects)) {
        await expect(page.locator(`.sidebar-content a[href="${retired}"]`)).toHaveCount(0);
      }
    }
  });
});

test("search finds consolidated security content at its current route", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Control+k");
  const search = page.getByRole("dialog", { name: "Search" });
  await search.getByRole("textbox", { name: "Search", exact: true }).fill("replay protection");
  const result = search.locator('a[href*="/security/trust-model/"]').first();
  await expect(result).toBeVisible();
  for (const retired of Object.keys(redirects)) {
    await expect(search.locator(`a[href*="${retired}"]`)).toHaveCount(0);
  }
  await result.click();
  await expect(page.getByRole("heading", { level: 1, name: "Security from Monero work" })).toBeVisible();
});

test("the docs homepage serves the protocol introduction", async ({ page }) => {
  await page.goto("/");
  const article = page.getByRole("main");
  await expect(article).toContainText("Chainjump is an intent-based swap protocol for Ethereum to Monero swaps.");
  await expect(article.getByRole("columnheader", { name: "Chainjump", exact: true })).toBeVisible();
  await expect(article.getByRole("heading", { name: "Architecture", exact: true })).toBeVisible();
  await expect(article.getByRole("link", { name: "bug bounty", exact: true }))
    .toHaveAttribute("href", "https://docs.chainjump.org/bug-bounty/");
  const publicKey = readFileSync(new URL("../security.asc", import.meta.url), "utf8").trim();
  await expect(article.locator("pre code")).toHaveText(publicKey, { useInnerText: true });
});

test("the Introduction centers its wide comparison and uses a collapsible section menu", async ({ page }) => {
  await page.goto("/");
  const comparison = page.getByRole("region", { name: "Swap comparison" });
  for (const width of [768, 1024, 1152, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const navRight = await page.locator("#starlight__sidebar").evaluate((el) => el.getBoundingClientRect().right);
    const center = (navRight + width) / 2;
    const table = (await comparison.getByRole("table").boundingBox())!;
    const prose = (await page.locator(".sl-markdown-content > p").first().boundingBox())!;
    expect(table.x + table.width / 2, `table center at ${width}px`).toBeCloseTo(center, 0);
    expect(prose.x + prose.width / 2, `prose center at ${width}px`).toBeCloseTo(center, 0);
    if (width >= 1152) expect(table.width).toBeGreaterThan(prose.width);
    expect(await comparison.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  }

  const menu = page.locator("mobile-starlight-toc");
  await menu.locator("summary").click();
  await menu.getByRole("link", { name: "Architecture", exact: true }).click();
  await expect(page).toHaveURL(/\/#architecture$/);
  await expect(menu.locator("details")).not.toHaveAttribute("open");
  await expect(page.locator("#architecture")).toBeInViewport();

  await page.goto("/guides/create-swap/");
  await expect(page.locator(".right-sidebar-panel").getByRole("navigation")).toBeVisible();
});

test("the swap comparison scrolls independently on small screens", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const comparison = page.getByRole("region", { name: "Swap comparison" });
  await comparison.press("ArrowRight");
  await expect.poll(() => comparison.evaluate((region) => region.scrollLeft)).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("every substantive page is attributed and fits a narrow viewport", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [slug, metadata] of Object.entries(snapshot.pages) as [string, { title: string; authorship?: string }][]) {
    const response = await page.goto(`/${slug}/`);
    expect(response?.status(), slug).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: metadata.title, exact: true })).toBeVisible();
    if (metadata.authorship === "human") {
      await expect(page.locator("main [data-docs-human-label]")).toHaveText("Human-generated");
      await expect(page.locator("[data-docs-ai-label]")).toHaveCount(0);
    } else {
      await expect(page.locator("main [data-docs-ai-label]")).toHaveText("AI-generated");
      await expect(page.locator("[data-docs-human-label]")).toHaveCount(0);
    }
    if (slug === "bug-bounty") {
      await expect(page.locator(".sl-markdown-content > p:nth-child(-n+3)")).toHaveText([
        "All issues must be submitted to security@(website).org.",
        "ALL EMAILS MUST BE ENCRYPTED WITH THE SECURITY PGP KEY OR YOU WILL FORFEIT ANY REWARD.",
        "Include your own PGP key in the encrypted message to facilitate response.",
      ]);
      await expect(page.locator(".sl-markdown-content code")).toHaveText("security@(website).org");
      await expect(page.getByRole("link", { name: "PGP KEY", exact: true }))
        .toHaveAttribute("href", "https://chainjump.org/security-pgp-key.txt");
      const active = page.locator('.sidebar-content a[aria-current="page"]');
      await expect(active).toHaveText("Bug bounty");
      expect(await active.evaluate((link) => link.closest("details"))).toBeNull();
      expect(await active.evaluate((link) => link.closest("li")?.previousElementSibling?.textContent?.trim()))
        .toBe("Introduction");
      const securityKey = readFileSync(new URL("../security.asc", import.meta.url));
      for (const port of [4173, 4174]) {
        const keyResponse = await request.get(`http://127.0.0.1:${port}/security-pgp-key.txt`);
        expect(keyResponse.status()).toBe(200);
        expect(keyResponse.headers()["content-type"]).toMatch(/^text\/plain\b/);
        expect((await keyResponse.body()).equals(securityKey)).toBe(true);
      }
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth), slug).toBeLessThanOrEqual(390);
    expect(await page.evaluate(() =>
      (window as unknown as { docsPolicyViolations: string[] }).docsPolicyViolations), slug).toEqual([]);
  }
});

test("IMPORTANT is directly under Solver operators with the two human-provided requirements", async ({ page }) => {
  await page.goto("/solvers/important/");
  await expect(page.getByRole("heading", { level: 1, name: "IMPORTANT", exact: true })).toBeVisible();
  const active = page.locator('.sidebar-content a[aria-current="page"]');
  await expect(active).toHaveText("IMPORTANT");
  const ancestors = await active.evaluate((link) => {
    const labels = [];
    for (let node = link.parentElement; node; node = node.parentElement) {
      if (node instanceof HTMLDetailsElement) labels.push(node.querySelector("summary")?.textContent?.trim());
    }
    return labels;
  });
  expect(ancestors).toEqual(["Solver operators"]);
  await expect(page.locator("main [data-docs-human-label]")).toHaveText("Human-generated");
  await expect(page.locator("[data-docs-ai-label]")).toHaveCount(0);
  await expect(page.locator(".sl-markdown-content ol > li")).toHaveText([
    "The solver must not expose its IP or other means of access to the public; otherwise, it can be DDoSed to force it to fail to prove and settle a paid intent.",
    "The solver RPC must include reverting transactions in blocks and must be MEV-protected.",
  ]);
  await expect(page.getByText("Failure to adhere could result in total loss.", { exact: true })).toBeVisible();
});

test("a deep route opens its sidebar ancestors and works without flattening the hierarchy", async ({ page }) => {
  await page.goto("/solvers/operations/recovery/");
  const active = page.locator('.sidebar-content a[aria-current="page"]');
  await expect(active).toHaveText("Recovery and manual commands");
  const ancestors = await active.evaluate((link) => {
    const labels = [];
    for (let node = link.parentElement; node; node = node.parentElement) {
      if (node instanceof HTMLDetailsElement) labels.push({ label: node.querySelector("summary")?.textContent?.trim(), open: node.open });
    }
    return labels;
  });
  expect(ancestors).toEqual([
    { label: "Operations", open: true },
    { label: "Solver operators", open: true },
  ]);
});

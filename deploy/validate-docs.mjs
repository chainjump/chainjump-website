import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import redirects from "../docs/redirects.mjs";
import deployment from "../src/lib/fixtures/mainnet-deployment.json" with { type: "json" };

const output = new URL("../build/", import.meta.url);
const files = await readdir(output, { recursive: true });
const pages = files.filter((file) => file.endsWith(".html"));
const redirectFiles = new Map(Object.entries(redirects).map(([from, to]) => [`${from.slice(1)}index.html`, to]));
const nginxRedirects = await readFile(new URL("nginx/docs-redirects.conf", import.meta.url), "utf8");
const nginx = await readFile(new URL("nginx/chainjump.conf", import.meta.url), "utf8");
assert(nginx.includes("include /srv/chainjump-website/deploy/nginx/docs-redirects.conf;"));
const configuredRedirects = [...nginxRedirects.matchAll(/location ~ \^(\/[\w/-]+)\/\?\$\s*\{\s*return 301 "([^"]+)";\s*\}/g)];
assert.deepEqual(Object.fromEntries(configuredRedirects.map(([, from, to]) => [`${from}/`, to])), redirects,
  "Nginx permanent redirects must match Astro, with and without trailing slashes");
for (const file of redirectFiles.keys()) assert(pages.includes(file), `Missing static redirect: ${file}`);
assert(pages.includes("index.html"), "Build the documentation before validating it");
assert(pages.includes("404.html"), "The documentation must include its 404 page");
const humanPages = new Set(["solvers/important/index.html", "bug-bounty/index.html"]);
for (const page of humanPages) assert(pages.includes(page), `Missing human-generated page: ${page}`);
assert(files.includes("pagefind/pagefind.js"), "The search bundle must be deployed");
assert(files.some((file) => file.startsWith("_astro/") && file.endsWith(".css")),
  "The documentation stylesheet must be deployed");
const securityKey = await readFile(new URL("../security.asc", import.meta.url));
assert(securityKey.toString("utf8").startsWith("-----BEGIN PGP PUBLIC KEY BLOCK-----"),
  "The published security key must be a public PGP key");
for (const asset of [new URL("../public/security-pgp-key.txt", import.meta.url), new URL("security-pgp-key.txt", output)]) {
  assert((await readFile(asset)).equals(securityKey), `${asset.pathname}: must preserve the exact contents of security.asc`);
}
const documents = new Map(await Promise.all(pages.map(async (page) =>
  [page, await readFile(new URL(page, output), "utf8")])));
const plainText = (html) => html
  .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
  .replace(/<!--[\s\S]*?-->/g, "")
  .replace(/<[^>]+>/g, " ")
  .replace(/\s+/g, " ").trim();

for (const page of pages) {
  const html = documents.get(page);
  assert(/<!doctype html>/i.test(html), `${page}: missing HTML document`);
  assert(html.indexOf('<meta charset="utf-8"') >= 0 && html.indexOf('<meta charset="utf-8"') < 1024,
    `${page}: character encoding must precede the generated policy`);
  assert(/http-equiv="content-security-policy"/i.test(html), `${page}: missing generated CSP`);
  if (redirectFiles.has(page)) {
    const target = redirectFiles.get(page);
    assert(!/<(?:script|style)\b/i.test(html), `${page}: redirect must not execute code`);
    assert(html.includes("default-src 'none'"), `${page}: redirect must deny resource loading`);
    assert(html.includes(`http-equiv="refresh" content="0;url=${target}"`), `${page}: incorrect redirect`);
    assert(html.includes(`rel="canonical" href="https://docs.chainjump.org${target}"`), `${page}: incorrect canonical URL`);
    assert(html.includes('name="robots" content="noindex"'), `${page}: redirects must not be indexed`);
    assert(!html.includes("data-pagefind-body"), `${page}: redirect must not become a search result`);
    const [pathname, anchor] = target.split("#");
    const targetHtml = documents.get(`${pathname.slice(1)}index.html`);
    assert(targetHtml && !redirectFiles.has(`${pathname.slice(1)}index.html`), `${page}: missing destination or redirect chain`);
    if (anchor) assert(targetHtml.includes(`id="${anchor}"`), `${page}: missing destination anchor`);
    continue;
  }
  assert(html.includes("<main"), `${page}: missing main content`);
  assert(html.includes("sha256-"), `${page}: missing script/style CSP hashes`);
  assert(!/script-src[^;]*'unsafe-inline'/.test(html), `${page}: unrestricted inline scripts`);
  const policy = html.match(/<meta\b[^>]*http-equiv="content-security-policy"[^>]*>/i)[0];
  assert(html.indexOf(policy) < html.indexOf("<script"), `${page}: script before the CSP`);
  for (const [, attrs, script] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\bsrc\s*=/i.test(attrs)) continue;
    const hash = createHash("sha256").update(script.replace(/\r\n?/g, "\n")).digest("base64");
    assert(policy.includes(`sha256-${hash}`), `${page}: inline script missing from the CSP`);
  }

  // Fail the release if a page references an asset the staged docs would omit.
  for (const [, asset] of html.matchAll(/(?:src|href)="(\/(?:_astro|pagefind)\/[^"?#]+)"/g)) {
    assert((await stat(new URL(asset.slice(1), output))).isFile(), `${page}: missing ${asset}`);
  }

  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1];
  assert(main, `${page}: missing article`);
  const labels = [...main.matchAll(/\bdata-docs-ai-label(?:=|\s|>)/g)];
  const humanLabels = [...main.matchAll(/\bdata-docs-human-label(?:=|\s|>)/g)];
  assert.equal(humanLabels.length, humanPages.has(page) ? 1 : 0,
    `${page}: unexpected Human-generated attribution`);
  if (page === "index.html") {
    assert.equal(labels.length, 0, "The introduction must not have an AI-generated label");
    assert(plainText(main).includes("Chainjump is an intent-based swap protocol for Ethereum to Monero swaps."),
      "The docs homepage must publish the protocol introduction");
  } else if (humanPages.has(page)) {
    assert.equal(labels.length, 0, `${page}: a human-generated page must not have an AI-generated label`);
    assert(/data-docs-human-label[^>]*>Human-generated<\//.test(main), `${page}: attribution text changed`);
    if (page === "bug-bounty/index.html") {
      assert(plainText(main).startsWith("Bug bounty Human-generated All issues must be submitted to security@(website).org . " +
        "ALL EMAILS MUST BE ENCRYPTED WITH THE SECURITY PGP KEY OR YOU WILL FORFEIT ANY REWARD. " +
        "Include your own PGP key in the encrypted message to facilitate response. "),
        "Bug bounty must preserve the human-provided reporting requirements");
      assert(main.includes('<a href="https://chainjump.org/security-pgp-key.txt">PGP KEY</a>'),
        "PGP KEY must link to the public text file on the website");
      assert(main.includes(`<a href="https://etherscan.io/address/${deployment.address}#code">${deployment.address}</a>`),
        "The bug bounty must display the current Chainjump address and link it to Etherscan");
    }
  } else {
    assert.equal(labels.length, 1, `${page}: exactly one AI-generated label is required`);
    assert(/data-docs-ai-label[^>]*>AI-generated<\//.test(main), `${page}: attribution text changed`);
  }

  const pageUrl = new URL(page === "index.html" ? "/" : `/${page.replace(/index\.html$/, "")}`,
    "https://docs.chainjump.org");
  for (const [, href] of html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)) {
    const target = new URL(href.replaceAll("&amp;", "&"), pageUrl);
    if (target.origin !== pageUrl.origin) continue;
    assert(!Object.hasOwn(redirects, target.pathname), `${page}: update the link to retired route ${href}`);
    const pathname = decodeURIComponent(target.pathname);
    const targetFile = pathname.endsWith("/") ? `${pathname.slice(1)}index.html` : pathname.slice(1);
    const targetHtml = documents.get(targetFile);
    if (targetHtml === undefined) {
      assert(files.includes(targetFile), `${page}: missing internal target ${href}`);
      continue;
    }
    if (target.hash) {
      const anchor = decodeURIComponent(target.hash.slice(1));
      assert([...targetHtml.matchAll(/\bid="([^"]+)"/g)].some(([, id]) => id === anchor),
        `${page}: missing internal anchor ${href}`);
    }
  }
}

console.log(`Validated ${pages.length - redirectFiles.size} documentation pages, ${redirectFiles.size} redirects, authorship labels, introduction, links, CSP, built assets, and the security public key.`);

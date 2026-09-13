import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";

const output = new URL("../build/", import.meta.url);
const files = await readdir(output, { recursive: true });
const pages = files.filter((file) => file.endsWith(".html"));
assert(pages.includes("index.html"), "Build the documentation before validating it");
assert(pages.includes("404.html"), "The documentation must include its 404 page");
const humanPages = new Set(["solvers/important/index.html", "bug-bounty/index.html"]);
for (const page of humanPages) assert(pages.includes(page), `Missing human-generated page: ${page}`);
assert(files.includes("pagefind/pagefind.js"), "The search bundle must be deployed");
assert(files.some((file) => file.startsWith("_astro/") && file.endsWith(".css")),
  "The documentation stylesheet must be deployed");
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
  assert(html.includes("<main"), `${page}: missing main content`);
  assert(html.indexOf('<meta charset="utf-8"') >= 0 && html.indexOf('<meta charset="utf-8"') < 1024,
    `${page}: character encoding must precede the generated policy`);
  assert(/http-equiv="content-security-policy"/i.test(html), `${page}: missing generated CSP`);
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
    assert.equal(plainText(main), "Coming soon", "The introduction must contain only Coming soon");
  } else if (humanPages.has(page)) {
    assert.equal(labels.length, 0, `${page}: a human-generated page must not have an AI-generated label`);
    assert(/data-docs-human-label[^>]*>Human-generated<\//.test(main), `${page}: attribution text changed`);
    if (page === "bug-bounty/index.html") {
      assert.equal(plainText(main), "Bug bounty Human-generated Coming soon", "Bug bounty must remain a Coming soon placeholder");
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

console.log(`Validated ${pages.length} documentation pages, authorship labels, blank introduction, links, CSP, and built assets.`);

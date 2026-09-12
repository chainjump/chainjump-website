import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";

// Astro hashes bundled scripts, but Starlight also emits `is:inline` scripts
// for search shortcuts, sidebar restoration, and synchronized tabs. Hash their
// final HTML bytes rather than coupling the policy to vendor component sources.
export default function inlineScriptCsp() {
  return {
    name: "chainjump:inline-script-csp",
    hooks: {
      "astro:build:done": async ({ dir }) => {
        const files = await readdir(dir, { recursive: true });
        for (const file of files.filter((name) => name.endsWith(".html"))) {
          const url = new URL(file, dir);
          let html = await readFile(url, "utf8");
          const meta = html.match(/<meta\b[^>]*http-equiv="content-security-policy"[^>]*>/i)?.[0];
          if (!meta || !meta.includes("script-src ")) {
            throw new Error(`${file}: Astro did not generate the expected CSP`);
          }
          const hashes = new Set();
          for (const [, attrs, script] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
            if (/\bsrc\s*=/i.test(attrs)) continue;
            const hash = createHash("sha256").update(script.replace(/\r\n?/g, "\n")).digest("base64");
            if (!meta.includes(`sha256-${hash}`)) hashes.add(`'sha256-${hash}'`);
          }
          const policy = meta.replace(/script-src ([^;]*);/, (_, sources) =>
            `script-src ${sources} ${[...hashes].join(" ")};`);
          // The policy must precede even the early theme script to protect the
          // entire document. Framing restrictions remain in the Nginx header.
          html = html.replace(meta, "");
          const head = html.match(/<head>\s*<meta charset="[^"]+"\s*\/?>/i)?.[0];
          if (!head) throw new Error(`${file}: missing leading character encoding declaration`);
          html = html.replace(head, `${head}${policy}`);
          await writeFile(url, html);
        }
      },
    },
  };
}

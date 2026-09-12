import { preview } from "astro";
import { fileURLToPath } from "node:url";

// Use the public API so Playwright owns the process. Astro's CLI can otherwise
// detach its preview server automatically when running in an agent environment.
await preview({
  root: fileURLToPath(new URL("../docs/", import.meta.url)),
  server: { host: "127.0.0.1", port: 4174 },
});

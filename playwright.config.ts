import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: true,
  reporter: "line",
  use: {
    browserName: "chromium",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "app", testIgnore: "docs.spec.ts", use: { baseURL: "http://127.0.0.1:4173" } },
    { name: "docs", testMatch: "docs.spec.ts", use: { baseURL: "http://127.0.0.1:4174" } },
  ],
  webServer: [
    {
      command: "npm run preview -- --host 127.0.0.1 --port 4173",
      url: "http://127.0.0.1:4173",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: "node tests/preview-docs.mjs",
      url: "http://127.0.0.1:4174",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
  ],
});

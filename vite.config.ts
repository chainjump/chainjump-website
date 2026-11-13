import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const apiProxy = {
  "/api/kucoin/quote": {
    target: "https://chainjump.org",
    changeOrigin: true,
  },
  "/api/history": { target: "http://127.0.0.1:8787" },
  "/api/health": { target: "http://127.0.0.1:8787" },
  "/api/rpc": { target: "http://127.0.0.1:8787" },
  "/september/api": { target: "http://127.0.0.1:8788", rewrite: (path: string) => path.replace(/^\/september/, "") },
};

export default defineConfig({
  plugins: [react()],
  server: { proxy: apiProxy },
  preview: { proxy: apiProxy },
  build: {
    outDir: "dist",
    sourcemap: false,
    target: "es2022",
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
    coverage: {
      enabled: false,
    },
  },
});

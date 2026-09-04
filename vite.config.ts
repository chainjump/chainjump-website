import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const kucoinProxy = {
  "/api/kucoin/quote": {
    target: "https://chainjump.org",
    changeOrigin: true,
  },
};

export default defineConfig({
  plugins: [react()],
  server: { proxy: kucoinProxy },
  preview: { proxy: kucoinProxy },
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

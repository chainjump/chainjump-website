import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const kucoinProxy = {
  "/api/kucoin/eth-usdt": {
    target: "https://api.kucoin.com",
    changeOrigin: true,
    rewrite: () => "/api/v1/market/orderbook/level1?symbol=ETH-USDT",
  },
  "/api/kucoin/xmr-usdt": {
    target: "https://api.kucoin.com",
    changeOrigin: true,
    rewrite: () => "/api/v1/market/orderbook/level1?symbol=XMR-USDT",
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
    include: ["src/**/*.test.ts"],
    coverage: {
      enabled: false,
    },
  },
});

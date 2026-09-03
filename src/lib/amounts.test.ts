import { describe, expect, it } from "vitest";

import {
  compactDecimal,
  formatEthAmount,
  formatXmrAmount,
  parseEthAmount,
  parseXmrAmount,
} from "./amounts";

describe("decimal amount conversion", () => {
  it("converts ETH and XMR without floating point arithmetic", () => {
    expect(parseEthAmount("1.000000000000000001")).toBe(1_000_000_000_000_000_001n);
    expect(parseEthAmount(".5")).toBe(500_000_000_000_000_000n);
    expect(parseXmrAmount("12.345678901234")).toBe(12_345_678_901_234n);
    expect(parseXmrAmount(".25")).toBe(250_000_000_000n);
    expect(formatEthAmount(1_250_000_000_000_000_000n)).toBe("1.25");
    expect(formatXmrAmount(12_345_678_901_234n)).toBe("12.3456");
    expect(formatXmrAmount(12_345_678_901_234n, 12)).toBe("12.345678901234");
  });

  it("rejects invalid, zero, over-precise, and overflowing values", () => {
    expect(() => parseEthAmount("0")).toThrow("greater than zero");
    expect(() => parseEthAmount("1e3")).toThrow("plain positive decimal");
    expect(() => parseXmrAmount("1.0000000000001")).toThrow("at most 12");
    expect(() => parseXmrAmount("18446745.000000000000")).toThrow("larger");
  });

  it("compacts display decimals deterministically", () => {
    expect(compactDecimal("12.340000", 4)).toBe("12.34");
    expect(compactDecimal("12.999999", 3)).toBe("12.999");
  });
});

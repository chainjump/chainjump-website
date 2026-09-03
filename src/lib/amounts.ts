import { formatEther, formatUnits } from "viem";

const UINT64_MAX = (1n << 64n) - 1n;

function parseDecimal(value: string, decimals: number, label: string): bigint {
  const trimmed = value.trim();
  const normalized = trimmed.startsWith(".") ? `0${trimmed}` : trimmed;
  const match = /^(?:0|[1-9]\d*)(?:\.(\d+))?$/.exec(normalized);
  if (!match) {
    throw new Error(`${label} must be a plain positive decimal.`);
  }

  const fraction = match[1] ?? "";
  if (fraction.length > decimals) {
    throw new Error(`${label} supports at most ${decimals} decimal places.`);
  }

  const [whole = "0"] = normalized.split(".");
  const paddedFraction = fraction.padEnd(decimals, "0");
  return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(paddedFraction || "0");
}
export function parseEthAmount(value: string): bigint {
  const amount = parseDecimal(value, 18, "ETH amount");
  if (amount === 0n) {
    throw new Error("ETH amount must be greater than zero.");
  }
  return amount;
}

export function parseXmrAmount(value: string): bigint {
  const amount = parseDecimal(value, 12, "XMR amount");
  if (amount === 0n) {
    throw new Error("XMR amount must be greater than zero.");
  }
  if (amount > UINT64_MAX) {
    throw new Error("XMR amount is larger than the contract allows.");
  }
  return amount;
}

export function formatEthAmount(value: bigint, maximumFractionDigits = 6): string {
  return compactDecimal(formatEther(value), maximumFractionDigits);
}

export function formatXmrAmount(value: bigint, maximumFractionDigits = 4): string {
  return compactDecimal(formatUnits(value, 12), maximumFractionDigits);
}

export function compactDecimal(value: string, maximumFractionDigits: number): string {
  const [whole = "0", fraction = ""] = value.split(".");
  const compactFraction = fraction.slice(0, maximumFractionDigits).replace(/0+$/, "");
  return compactFraction ? `${whole}.${compactFraction}` : whole;
}

export function formatInteger(value: bigint | number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
}

import { API_PREFIX, IS_SEPTEMBER_DEPLOYMENT } from "./contract";

export const SWAPS_PAUSED_MESSAGE = "New swaps are paused until the solver service is available. History and eligible refunds remain available.";

export async function newSwapsEnabled(): Promise<boolean> {
  if (IS_SEPTEMBER_DEPLOYMENT) return false;
  try {
    const response = await fetch(`${API_PREFIX}/health`, { cache: "no-store", signal: AbortSignal.timeout(4_000) });
    if (!response.ok) return false;
    const status = await response.json();
    return status.healthy === true && status.swapsEnabled === true;
  } catch {
    return false;
  }
}

export async function requireNewSwapsEnabled(): Promise<void> {
  if (!(await newSwapsEnabled())) throw new Error(SWAPS_PAUSED_MESSAGE);
}

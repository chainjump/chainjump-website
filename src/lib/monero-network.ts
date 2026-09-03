const MONERO_REQUEST_TIMEOUT_MS = 8_000;
const MINIMUM_HEALTHY_NODES = 3;
const MAXIMUM_TIP_SKEW = 3;

export const MONERO_NODES = [
  { name: "Fiatfaucet", url: "https://chad.fiatfaucet.com" },
  { name: "Cryptostorm", url: "https://xmr.cryptostorm.is" },
  { name: "Surveillance Monster", url: "https://xmr.surveillance.monster" },
  { name: "Doggett", url: "https://xmr4.doggett.tech:18089" },
  { name: "Cake Wallet", url: "https://xmr-node.cakewallet.com:18081" },
] as const;

interface MoneroInfoResponse {
  height?: unknown;
  mainnet?: unknown;
  status?: unknown;
  synchronized?: unknown;
  target_height?: unknown;
  untrusted?: unknown;
  wide_difficulty?: unknown;
  difficulty?: unknown;
}
export interface MoneroNodeObservation {
  name: string;
  tipHeight: number;
  difficulty: bigint;
}

export interface MoneroNetworkObservation {
  minimumPaymentHeight: bigint;
  networkDifficulty: bigint;
  observedAt: number;
  sources: MoneroNodeObservation[];
  unavailableSources: string[];
}

function parseDifficulty(info: MoneroInfoResponse): bigint {
  if (typeof info.wide_difficulty === "string" && /^0x[0-9a-fA-F]+$/.test(info.wide_difficulty)) {
    return BigInt(info.wide_difficulty);
  }
  if (typeof info.difficulty === "number" && Number.isSafeInteger(info.difficulty)) {
    return BigInt(info.difficulty);
  }
  throw new Error("Node omitted a valid difficulty.");
}

async function observeNode(node: (typeof MONERO_NODES)[number]): Promise<MoneroNodeObservation> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), MONERO_REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${node.url}/get_info`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const info = (await response.json()) as MoneroInfoResponse;
    if (
      info.status !== "OK" ||
      info.mainnet !== true ||
      info.synchronized !== true ||
      info.untrusted === true ||
      typeof info.height !== "number" ||
      !Number.isSafeInteger(info.height) ||
      info.height <= 1
    ) {
      throw new Error("Node is not a synchronized Monero mainnet daemon.");
    }
    if (
      typeof info.target_height === "number" &&
      info.target_height !== 0 &&
      info.target_height > info.height
    ) {
      throw new Error("Node is still synchronizing.");
    }
    return {
      name: node.name,
      tipHeight: info.height - 1,
      difficulty: parseDifficulty(info),
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

/** Observe several independent daemons and choose one above the highest reported tip. */
export async function observeMoneroNetwork(): Promise<MoneroNetworkObservation> {
  const results = await Promise.allSettled(MONERO_NODES.map(observeNode));
  const sources: MoneroNodeObservation[] = [];
  const unavailableSources: string[] = [];
  results.forEach((result, index) => {
    const node = MONERO_NODES[index];
    if (!node) return;
    if (result.status === "fulfilled") sources.push(result.value);
    else unavailableSources.push(node.name);
  });

  if (sources.length < MINIMUM_HEALTHY_NODES) {
    throw new Error(
      `Only ${sources.length} of ${MONERO_NODES.length} independent Monero nodes responded; at least ${MINIMUM_HEALTHY_NODES} are required.`,
    );
  }

  const heights = sources.map(({ tipHeight }) => tipHeight);
  const highestTip = Math.max(...heights);
  const lowestTip = Math.min(...heights);
  if (highestTip - lowestTip > MAXIMUM_TIP_SKEW) {
    throw new Error(
      `Independent Monero nodes disagree by ${highestTip - lowestTip} blocks; creating an intent is paused.`,
    );
  }

  return {
    minimumPaymentHeight: BigInt(highestTip + 1),
    networkDifficulty: sources.reduce(
      (highest, source) => (source.difficulty > highest ? source.difficulty : highest),
      0n,
    ),
    observedAt: Date.now(),
    sources: sources.sort((left, right) => left.name.localeCompare(right.name)),
    unavailableSources,
  };
}

export function moneroObservationIsFresh(observation: MoneroNetworkObservation): boolean {
  return Date.now() - observation.observedAt <= 60_000;
}

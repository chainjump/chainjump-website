const MONERO_REQUEST_TIMEOUT_MS = 8_000;
const MINIMUM_HEALTHY_NODES = 3;
const MAXIMUM_TIP_SKEW = 3;
// A UI safety bound, not a Monero consensus rule. Fail closed if even one
// otherwise healthy daemon would materially inflate the signing threshold.
const MAXIMUM_DIFFICULTY_SPREAD_PERCENT = 10n;
const MAXIMUM_DIFFICULTY = (1n << 128n) - 1n;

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
  let difficulty: bigint;
  if (typeof info.wide_difficulty === "string" && /^0x[0-9a-fA-F]+$/.test(info.wide_difficulty)) {
    difficulty = BigInt(info.wide_difficulty);
  } else if (typeof info.difficulty === "number" && Number.isSafeInteger(info.difficulty)) {
    difficulty = BigInt(info.difficulty);
  } else {
    throw new Error("Node omitted a valid difficulty.");
  }
  if (difficulty <= 0n || difficulty > MAXIMUM_DIFFICULTY) {
    throw new Error("Node reported an out-of-range difficulty.");
  }
  return difficulty;
}

async function observeNode(node: (typeof MONERO_NODES)[number]): Promise<MoneroNodeObservation> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), MONERO_REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${node.url}/get_info`, {
      method: "POST",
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

/** Require independent daemon agreement before choosing conservative intent terms. */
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

  const lowestDifficulty = sources.reduce(
    (lowest, source) => (source.difficulty < lowest ? source.difficulty : lowest),
    MAXIMUM_DIFFICULTY,
  );
  const highestDifficulty = sources.reduce(
    (highest, source) => (source.difficulty > highest ? source.difficulty : highest),
    0n,
  );
  if (highestDifficulty * 100n > lowestDifficulty * (100n + MAXIMUM_DIFFICULTY_SPREAD_PERCENT)) {
    throw new Error(
      "Independent Monero nodes disagree on difficulty by more than 10%; creating an intent is paused.",
    );
  }

  return {
    minimumPaymentHeight: BigInt(highestTip + 1),
    networkDifficulty: highestDifficulty,
    observedAt: Date.now(),
    sources: sources.sort((left, right) => left.name.localeCompare(right.name)),
    unavailableSources,
  };
}

export function moneroObservationIsFresh(observation: MoneroNetworkObservation): boolean {
  return Date.now() - observation.observedAt <= 60_000;
}

import {
  createPublicClient,
  createWalletClient,
  custom,
  getAddress,
  http,
  keccak256,
  stringToHex,
  type Address,
  type EIP1193Provider,
  type Transport,
} from "viem";
import { mainnet } from "viem/chains";

import {
  CHAINJUMP_ABI,
  CONTRACT_ADDRESS,
  EXPECTED_DEPLOYMENT,
  EXPECTED_RUNTIME_CODE_HASH,
} from "./contract";

const RPC_URLS = [
  "https://eth.drpc.org",
  "https://rpc.mevblocker.io",
  "https://mainnet.gateway.tenderly.co",
] as const;
const GAS_ESTIMATE_RECIPIENT = "4".padEnd(95, "1");
const GAS_RESERVE_BPS = 20_000n;
const BASIS_POINTS = 10_000n;

const attestationClients = RPC_URLS.map((url) =>
  createPublicClient({
    chain: mainnet,
    cacheTime: 0,
    transport: http(url, { retryCount: 1, timeout: 12_000 }),
  }),
);

export const liveRpcTransport: Transport = (options) => {
  const origin = typeof window === "undefined" ? "http://localhost" : window.location.origin;
  const transport = http(new URL("/api/rpc", origin).href, {
    batch: false,
    retryCount: 0,
    timeout: 30_000,
    fetchOptions: { cache: "no-store" },
  })(options);
  return {
    ...transport,
    // Some viem actions opt into in-flight deduplication themselves. Override
    // that option at the transport boundary as well as disabling value caches.
    request: ((args, requestOptions) => transport.request(args, {
      ...requestOptions, dedupe: false,
    })) as typeof transport.request,
  };
};

export const publicClient = createPublicClient({
  chain: mainnet,
  ccipRead: false,
  cacheTime: 0,
  batch: { multicall: false },
  transport: liveRpcTransport,
});

export function maximumIntentValue(
  balance: bigint,
  estimatedGas: bigint,
  feePerGas: bigint,
): bigint {
  if (balance <= 0n || estimatedGas <= 0n || feePerGas <= 0n) {
    throw new Error("A positive balance and gas estimate are required.");
  }
  const estimatedFee = estimatedGas * feePerGas;
  const gasReserve = (estimatedFee * GAS_RESERVE_BPS + BASIS_POINTS - 1n) / BASIS_POINTS;
  if (gasReserve >= balance) {
    throw new Error("The ETH balance is too low to cover the estimated transaction fee.");
  }
  return balance - gasReserve;
}

/** Reserve twice the estimated createIntent fee for fee and gas-limit movement. */
export async function estimateMaximumIntentValue(account: Address, balance: bigint): Promise<bigint> {
  const [estimatedGas, feePerGas] = await Promise.all([
    publicClient.estimateContractGas({
      account,
      address: CONTRACT_ADDRESS,
      abi: CHAINJUMP_ABI,
      functionName: "createIntent",
      args: [stringToHex(GAS_ESTIMATE_RECIPIENT), 2n, 1n, 1n, 86_400],
      value: 1n,
    }),
    publicClient.getGasPrice(),
  ]);
  return maximumIntentValue(balance, estimatedGas, feePerGas);
}

export interface DeploymentAttestation {
  intentCounter: bigint;
  bondBps: number;
  auctionSeconds: number;
  minimumSettlementWindowSeconds: number;
  maximumSettlementWindowSeconds: number;
  rpcSourceCount: number;
}

async function attestThroughClient(
  client: (typeof attestationClients)[number],
): Promise<Omit<DeploymentAttestation, "rpcSourceCount">> {
  const [chainId, bytecode, intentCounter, bondBps, auctionSeconds, minimumWindow, maximumWindow] =
    await Promise.all([
      client.getChainId(),
      client.getBytecode({ address: CONTRACT_ADDRESS }),
      client.readContract({
        address: CONTRACT_ADDRESS,
        abi: CHAINJUMP_ABI,
        functionName: "intentCounter",
      }),
      client.readContract({
        address: CONTRACT_ADDRESS,
        abi: CHAINJUMP_ABI,
        functionName: "BOND_BPS",
      }),
      client.readContract({
        address: CONTRACT_ADDRESS,
        abi: CHAINJUMP_ABI,
        functionName: "AUCTION_SECONDS",
      }),
      client.readContract({
        address: CONTRACT_ADDRESS,
        abi: CHAINJUMP_ABI,
        functionName: "MIN_SETTLEMENT_WINDOW_SECONDS",
      }),
      client.readContract({
        address: CONTRACT_ADDRESS,
        abi: CHAINJUMP_ABI,
        functionName: "MAX_SETTLEMENT_WINDOW_SECONDS",
      }),
    ]);

  if (chainId !== EXPECTED_DEPLOYMENT.chainId) throw new Error("RPC is not on Ethereum mainnet.");
  if (!bytecode || keccak256(bytecode) !== EXPECTED_RUNTIME_CODE_HASH) {
    throw new Error("Settlement contract bytecode does not match the reviewed deployment.");
  }
  if (
    bondBps !== EXPECTED_DEPLOYMENT.bondBps ||
    auctionSeconds !== EXPECTED_DEPLOYMENT.auctionSeconds ||
    minimumWindow !== EXPECTED_DEPLOYMENT.minimumSettlementWindowSeconds ||
    maximumWindow !== EXPECTED_DEPLOYMENT.maximumSettlementWindowSeconds
  ) {
    throw new Error("Settlement contract parameters do not match the reviewed deployment.");
  }

  return {
    intentCounter,
    bondBps,
    auctionSeconds,
    minimumSettlementWindowSeconds: minimumWindow,
    maximumSettlementWindowSeconds: maximumWindow,
  };
}

export async function attestDeployment(): Promise<DeploymentAttestation> {
  const results = await Promise.allSettled(attestationClients.map(attestThroughClient));
  const attestations = results.flatMap((result) =>
    result.status === "fulfilled" ? [result.value] : [],
  );
  if (attestations.length < 2) {
    throw new Error(
      `Only ${attestations.length} of ${RPC_URLS.length} independent Ethereum RPCs verified the mainnet deployment.`,
    );
  }
  const attestation = attestations[0];
  if (!attestation) throw new Error("Ethereum deployment verification returned no result.");
  return { ...attestation, rpcSourceCount: attestations.length };
}

export function browserWalletClient(provider: EthereumProvider, account: Address) {
  return createWalletClient({
    account,
    chain: mainnet,
    transport: custom(provider as EIP1193Provider),
  });
}

export async function requestWalletAccount(provider: EthereumProvider): Promise<Address> {
  const accounts = await provider.request<string[]>({ method: "eth_requestAccounts" });
  const account = accounts[0];
  if (!account) throw new Error("MetaMask did not return an account.");
  return getAddress(account);
}

export async function currentWalletAccount(provider: EthereumProvider): Promise<Address | null> {
  const accounts = await provider.request<string[]>({ method: "eth_accounts" });
  return accounts[0] ? getAddress(accounts[0]) : null;
}

export async function walletChainId(provider: EthereumProvider): Promise<number> {
  const chainId = await provider.request<string>({ method: "eth_chainId" });
  return Number.parseInt(chainId, 16);
}

export async function switchWalletToMainnet(provider: EthereumProvider): Promise<void> {
  await provider.request({
    method: "wallet_switchEthereumChain",
    params: [{ chainId: "0x1" }],
  });
}

export function readableWalletError(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    const candidate = error as { code?: number; shortMessage?: string; message?: string };
    if (candidate.code === 4001) return "Request rejected in MetaMask.";
    if (candidate.shortMessage) return candidate.shortMessage;
    if (candidate.message) {
      const firstLine = candidate.message.split("\n")[0];
      if (firstLine) return firstLine;
    }
  }
  return "The wallet request could not be completed.";
}

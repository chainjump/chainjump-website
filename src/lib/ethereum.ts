import {
  createPublicClient,
  createWalletClient,
  custom,
  getAddress,
  http,
  stringToHex,
  type Address,
  type EIP1193Provider,
  type Hex,
  type Transport,
} from "viem";
import { mainnet } from "viem/chains";

import { API_PREFIX, CHAINJUMP_ABI, CONTRACT_ADDRESS } from "./contract";
import { RpcRateLimitError, rpcRetryAt } from "./rpc-rate-limit";

const GAS_ESTIMATE_RECIPIENT = "4".padEnd(95, "1");
const GAS_RESERVE_BPS = 20_000n;
const BASIS_POINTS = 10_000n;

export const liveRpcTransport: Transport = (options) => {
  let retryAt = 0;
  let active = 0;
  const waiting: Array<() => void> = [];
  const origin = typeof window === "undefined" ? "http://localhost" : window.location.origin;
  const transport = http(new URL(`${API_PREFIX}/rpc`, origin).href, {
    batch: false,
    retryCount: 0,
    timeout: 30_000,
    fetchOptions: { cache: "no-store" },
    onFetchResponse(response) {
      if (response.status !== 429) return;
      const header = response.headers.get("retry-after");
      const now = Date.now();
      const deadline = header && /^\d+$/.test(header) ? now + Number(header) * 1000 : Date.parse(header ?? "");
      retryAt = Math.max(retryAt, now + Math.min(86_400_000, Math.max(1000, Number.isFinite(deadline) ? deadline - now : 10_000)));
    },
  })(options);
  return {
    ...transport,
    // Some viem actions opt into in-flight deduplication themselves. Override
    // that option at the transport boundary as well as disabling value caches.
    request: (async (args, requestOptions) => {
      if (Date.now() < retryAt) throw new RpcRateLimitError(retryAt);
      // Match the gateway's per-IP concurrency limit. Hand each freed slot to
      // the next request immediately, without merging reads or spacing them out.
      if (active < 4) active++;
      else await new Promise<void>((resolve) => waiting.push(resolve));
      try {
        if (Date.now() < retryAt) throw new RpcRateLimitError(retryAt);
        return await transport.request(args, { ...requestOptions, dedupe: false });
      } catch (error) {
        if (Date.now() < retryAt) throw new RpcRateLimitError(retryAt);
        throw error;
      } finally {
        const next = waiting.shift();
        if (next) next();
        else active--;
      }
    }) as typeof transport.request,
  };
};

export const publicClient = createPublicClient({
  chain: mainnet,
  ccipRead: false,
  cacheTime: 0,
  batch: { multicall: false },
  transport: liveRpcTransport,
});

/** Quota exhaustion must not prevent preparing a refund for wallet approval. */
export async function prepareRefund(provider: EthereumProvider, account: Address, swapId: Hex) {
  const prepare = async (client: typeof publicClient) => {
    const { request } = await client.simulateContract({
      account, address: CONTRACT_ADDRESS, abi: CHAINJUMP_ABI, functionName: "expire", args: [swapId],
    });
    return { request, fromBlock: await client.getBlockNumber({ cacheTime: 0 }) };
  };
  try {
    return await prepare(publicClient);
  } catch (error) {
    if (rpcRetryAt(error) <= Date.now()) throw error;
    if (await walletChainId(provider) !== 1) throw new Error("Reconnect your wallet on Ethereum mainnet to prepare the refund.");
    return prepare(createPublicClient({
      chain: mainnet, ccipRead: false, cacheTime: 0, batch: { multicall: false },
      transport: custom(provider as EIP1193Provider, { retryCount: 0 }),
    }));
  }
}

/** Recover the actual submitted nonce while website RPC access is paused. */
export async function readWalletNonce(provider: EthereumProvider, account: Address, hash: Hex): Promise<number | undefined> {
  const client = createPublicClient({
    chain: mainnet, cacheTime: 0, transport: custom(provider as EIP1193Provider, { retryCount: 0 }),
  });
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      if (await walletChainId(provider) !== 1) return;
      const transaction = await client.getTransaction({ hash });
      if (await walletChainId(provider) !== 1) return;
      if (transaction.hash.toLowerCase() === hash.toLowerCase() && transaction.from.toLowerCase() === account.toLowerCase() &&
          Number.isSafeInteger(transaction.nonce) && transaction.nonce >= 0) return transaction.nonce;
      return;
    } catch {
      // A freshly broadcast transaction may not yet be visible to the wallet RPC.
      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
}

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
  const retryAt = rpcRetryAt(error);
  if (retryAt > Date.now()) return new RpcRateLimitError(retryAt).message;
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

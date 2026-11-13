import { parseAbi } from "viem";
import currentDeployment from "./fixtures/mainnet-deployment.json" with { type: "json" };
import septemberDeployment from "./fixtures/v05-mainnet-deployment.json" with { type: "json" };

// A full navigation selects one immutable deployment for every module, including
// receipt validation, pending transaction storage, history and refund signing.
export const IS_SEPTEMBER_DEPLOYMENT = typeof window !== "undefined" && /^\/september(?:\/|$)/.test(window.location.pathname);
export const API_PREFIX = IS_SEPTEMBER_DEPLOYMENT ? "/september/api" : "/api";
const deployment = IS_SEPTEMBER_DEPLOYMENT ? septemberDeployment : currentDeployment;
export const CONTRACT_ADDRESS = deployment.address as `0x${string}`;
export const CONTRACT_DEPLOYMENT_BLOCK = BigInt(deployment.deploymentBlock);
export const EXPECTED_RUNTIME_CODE_HASH = deployment.runtimeCodeHash as `0x${string}`;

export const EXPECTED_DEPLOYMENT = {
  chainId: 1,
  bondBps: 500,
  auctionSeconds: 61,
  minimumSettlementWindowSeconds: 3_600,
  maximumSettlementWindowSeconds: 86_400,
  solverMinimumSettlementWindowSeconds: 7_200,
  maximumDifficultyMultiplier: 4,
} as const;

export const CHAINJUMP_ABI = parseAbi([
  "function createIntent(bytes recipientAddress, uint64 minXmrAmount, uint64 minPaymentHeight, uint128 randomxDifficulty, uint32 settlementWindowSeconds) payable returns (bytes32 swapId)",
  "function expire(bytes32 swapId)",
  "event IntentCreated(bytes32 indexed swapId, address indexed user, bytes recipientAddress, uint256 ethPrincipal, uint64 minXmrAmount, uint64 minPaymentHeight, uint128 randomxDifficulty, uint256 auctionEndTimestamp, uint256 deadlineTimestamp)",
  "event BestBidChanged(bytes32 indexed swapId, address indexed bestSolver, uint64 bidXmrAmount)",
  "event SwapSettled(bytes32 indexed swapId, bytes32 indexed txid)",
  "event SwapExpired(bytes32 indexed swapId)",
  "error InvalidRecipientLength()",
  "error ZeroPrincipal()",
  "error ZeroIntentField()",
  "error InvalidSettlementWindow()",
  "error SwapNotFound()",
  "error AuctionNotEnded()",
  "error SettlementDeadlineNotReached()",
  "error EthTransferFailed(address recipient, uint256 amount)",
]);

export const ETHERSCAN_BASE_URL = "https://etherscan.io";
export const CONTRACT_URL = `${ETHERSCAN_BASE_URL}/address/${CONTRACT_ADDRESS}`;

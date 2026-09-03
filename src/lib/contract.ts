import { parseAbi, parseAbiItem } from "viem";

export const CONTRACT_ADDRESS = "0xf4990379eb483325373b8fa21c9c82f3aaafa56e" as const;
export const CONTRACT_DEPLOYMENT_BLOCK = 25_893_052n;
export const EXPECTED_RUNTIME_CODE_HASH =
  "0x362c01d694d02569af4a2bd2bfd881aa6e39b2ac273292087e58b49150c9d3ed" as const;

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
  "function intentCounter() view returns (uint256)",
  "function BOND_BPS() view returns (uint32)",
  "function AUCTION_SECONDS() view returns (uint32)",
  "function MIN_SETTLEMENT_WINDOW_SECONDS() view returns (uint32)",
  "function MAX_SETTLEMENT_WINDOW_SECONDS() view returns (uint32)",
  "function PROGRAM_VKEY() view returns (bytes32)",
  "function SP1_VERIFIER() view returns (address)",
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

export const INTENT_CREATED_EVENT = parseAbiItem(
  "event IntentCreated(bytes32 indexed swapId, address indexed user, bytes recipientAddress, uint256 ethPrincipal, uint64 minXmrAmount, uint64 minPaymentHeight, uint128 randomxDifficulty, uint256 auctionEndTimestamp, uint256 deadlineTimestamp)",
);

export const BEST_BID_CHANGED_EVENT = parseAbiItem(
  "event BestBidChanged(bytes32 indexed swapId, address indexed bestSolver, uint64 bidXmrAmount)",
);

export const SWAP_SETTLED_EVENT = parseAbiItem(
  "event SwapSettled(bytes32 indexed swapId, bytes32 indexed txid)",
);

export const SWAP_EXPIRED_EVENT = parseAbiItem(
  "event SwapExpired(bytes32 indexed swapId)",
);

export const ETHERSCAN_BASE_URL = "https://etherscan.io";
export const CONTRACT_URL = `${ETHERSCAN_BASE_URL}/address/${CONTRACT_ADDRESS}`;

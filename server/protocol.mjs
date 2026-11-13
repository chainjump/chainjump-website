import { parseAbi } from "viem";
import currentDeployment from "../src/lib/fixtures/mainnet-deployment.json" with { type: "json" };
import septemberDeployment from "../src/lib/fixtures/v05-mainnet-deployment.json" with { type: "json" };

if (![undefined, "current", "september"].includes(process.env.CHAINJUMP_DEPLOYMENT)) throw new Error("Unknown deployment selection.");
export const IS_SEPTEMBER_DEPLOYMENT = process.env.CHAINJUMP_DEPLOYMENT === "september";
const deployment = IS_SEPTEMBER_DEPLOYMENT ? septemberDeployment : currentDeployment;

// The server and browser are bound to the same reviewed, immutable deployment.
export const DEPLOYMENT = deployment;
export const CONTRACT = deployment.address.toLowerCase();
export const FIRST_BLOCK = deployment.deploymentBlock;
export const ABI = parseAbi([
  "function createIntent(bytes recipientAddress, uint64 minXmrAmount, uint64 minPaymentHeight, uint128 randomxDifficulty, uint32 settlementWindowSeconds) payable returns (bytes32 swapId)",
  "function expire(bytes32 swapId)",
  "event IntentCreated(bytes32 indexed swapId, address indexed user, bytes recipientAddress, uint256 ethPrincipal, uint64 minXmrAmount, uint64 minPaymentHeight, uint128 randomxDifficulty, uint256 auctionEndTimestamp, uint256 deadlineTimestamp)",
  "event BestBidChanged(bytes32 indexed swapId, address indexed bestSolver, uint64 bidXmrAmount)",
  "event SwapSettled(bytes32 indexed swapId, bytes32 indexed txid)",
  "event SwapExpired(bytes32 indexed swapId)",
]);

export const json = (value) => JSON.stringify(value, (_, item) => typeof item === "bigint" ? item.toString() : item);
export const hex = (value) => `0x${BigInt(value).toString(16)}`;
export const isHash = (value) => typeof value === "string" && /^0x[\da-f]{64}$/i.test(value);
export const isAddress = (value) => typeof value === "string" && /^0x[\da-f]{40}$/i.test(value);

export function blockHeader(block) {
  const number = Number(BigInt(block?.number ?? -1));
  const timestamp = Number(BigInt(block?.timestamp ?? -1));
  if (!Number.isSafeInteger(number) || number < 0 || !Number.isSafeInteger(timestamp) || timestamp < 0 ||
      !isHash(block?.hash) || !isHash(block?.parentHash)) throw new Error("Invalid block header.");
  return { number, hash: block.hash.toLowerCase(), parentHash: block.parentHash.toLowerCase(), timestamp };
}

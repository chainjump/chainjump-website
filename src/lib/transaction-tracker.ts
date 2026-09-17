import {
  TransactionReceiptNotFoundError,
  type Address,
  type Hash,
  type TransactionReceipt,
} from "viem";

import { publicClient } from "./ethereum";
import { rpcRetryAt } from "./rpc-rate-limit";

function pollingInterval(submittedAt: number): number {
  const age = Date.now() - submittedAt;
  return age >= 3_600_000 ? 60_000 : age >= 300_000 ? 15_000 : 4_000;
}
const MAXIMUM_BACKFILL_BLOCKS_PER_POLL = 10;

export interface TransactionTracker {
  receipt: Promise<TransactionReceipt>;
  check: () => void;
  stop: () => void;
}

async function readReceipt(hash: Hash): Promise<TransactionReceipt | undefined> {
  try {
    return await publicClient.getTransactionReceipt({ hash });
  } catch (error) {
    if (error instanceof TransactionReceiptNotFoundError) return undefined;
    throw error;
  }
}

/** One page-lifetime monitor; neither UI timeouts nor RPC failures reset it. */
export function trackTransaction({
  hash,
  account,
  fromBlock,
  nonce: savedNonce,
  submittedAt = Date.now(),
  readNonce,
  onNonce,
  onRateLimit,
}: {
  hash: Hash;
  account: Address;
  // Read before requesting the wallet signature, not after receiving its hash.
  fromBlock: bigint;
  nonce?: number;
  submittedAt?: number;
  readNonce?: () => Promise<number | undefined>;
  onNonce?: (nonce: number) => void;
  onRateLimit?: (retryAt: number) => void;
}): TransactionTracker {
  let nonce: number | undefined = savedNonce;
  let stopped = false;
  let polling = false;
  let checkRequested = false;
  let retryAt = 0;
  let nonceLookupStarted = false;
  let backfillBlock: bigint | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let resolveReceipt!: (receipt: TransactionReceipt) => void;
  const receipt = new Promise<TransactionReceipt>((resolve) => { resolveReceipt = resolve; });

  async function receiptInBlock(blockNumber: bigint): Promise<TransactionReceipt | undefined> {
    const block = await publicClient.getBlock({ blockNumber, includeTransactions: true });
    const replacement = block.transactions.find(
      (transaction) => transaction.from.toLowerCase() === account.toLowerCase() && transaction.nonce === nonce,
    );
    if (!replacement) return undefined;
    const confirmed = await readReceipt(replacement.hash);
    if (!confirmed || confirmed.blockHash !== block.hash || confirmed.blockNumber !== blockNumber ||
        confirmed.transactionHash.toLowerCase() !== replacement.hash.toLowerCase() ||
        confirmed.from.toLowerCase() !== account.toLowerCase()) {
      throw new Error("Replacement receipt is not yet consistent with its block.");
    }
    return confirmed;
  }

  async function findReceipt(): Promise<TransactionReceipt | undefined> {
    // Save the actual submitted nonce, not a guessed pending account nonce.
    // The original transaction can disappear from RPCs after replacement.
    if (nonce === undefined) {
      try {
        const transaction = await publicClient.getTransaction({ hash });
        if (
          transaction.hash.toLowerCase() !== hash.toLowerCase() ||
          transaction.from.toLowerCase() !== account.toLowerCase() ||
          !Number.isSafeInteger(transaction.nonce) || transaction.nonce < 0
        ) {
          throw new Error("RPC returned a different submitted transaction.");
        }
        nonce = transaction.nonce;
        onNonce?.(nonce);
      } catch (error) {
        if (rpcRetryAt(error) > Date.now()) {
          if (readNonce && !nonceLookupStarted && !stopped) {
            nonceLookupStarted = true;
            // Capture replacement metadata during the cooldown without delaying
            // receipt tracking or recreating a record after this monitor stops.
            void readNonce().then((value) => {
              if (!stopped && nonce === undefined && value !== undefined) {
                nonce = value;
                onNonce?.(value);
              }
            }).catch(() => undefined);
          }
          throw error;
        }
        // Still check the original receipt if transaction lookup is unavailable.
        // Without its actual nonce we cannot safely infer a replacement.
      }
    }

    const originalReceipt = await readReceipt(hash);
    if (originalReceipt) {
      if (originalReceipt.transactionHash.toLowerCase() !== hash.toLowerCase() ||
          originalReceipt.from.toLowerCase() !== account.toLowerCase() || originalReceipt.blockNumber < fromBlock) {
        throw new Error("RPC returned a different receipt.");
      }
      const block = await publicClient.getBlock({ blockNumber: originalReceipt.blockNumber });
      if (block.hash !== originalReceipt.blockHash) throw new Error("Receipt is not canonical yet.");
      return originalReceipt;
    }
    if (nonce === undefined) return undefined;

    const head = await publicClient.getBlockNumber({ cacheTime: 0 });
    const count = await publicClient.getTransactionCount({ address: account, blockNumber: head });
    if (count <= nonce || head < fromBlock) return undefined;

    // The nonce has been mined. Search the entire interval since submission,
    // including blocks mined during a timeout, RPC outage, or suspended tab.
    // Historical nonce reads locate the block without downloading every block.
    try {
      let low = fromBlock;
      let high = head;
      while (low < high && !stopped) {
        const middle = (low + high) / 2n;
        const middleCount = await publicClient.getTransactionCount({
          address: account,
          blockNumber: middle,
        });
        if (middleCount > nonce) high = middle;
        else low = middle + 1n;
      }
      if (stopped) return undefined;
      const confirmed = await receiptInBlock(low);
      if (confirmed) return confirmed;
    } catch (error) {
      if (rpcRetryAt(error) > Date.now()) throw error;
      // Not every RPC serves historical account state. Block bodies can still
      // recover the replacement; preserve this slower scan's progress as well.
    }

    backfillBlock ??= head;
    for (let index = 0; index < MAXIMUM_BACKFILL_BLOCKS_PER_POLL && !stopped; index += 1) {
      if (backfillBlock < fromBlock) {
        backfillBlock = undefined; // Rescan from the new head after an inconsistent RPC/reorg.
        break;
      }
      const confirmed = await receiptInBlock(backfillBlock);
      if (confirmed) return confirmed;
      backfillBlock -= 1n;
    }
    return undefined;
  }

  async function poll() {
    if (stopped) return;
    if (polling) {
      checkRequested = true;
      return;
    }
    if (Date.now() < retryAt) {
      clearTimeout(timer);
      timer = setTimeout(() => void poll(), retryAt - Date.now());
      return;
    }
    polling = true;
    try {
      const confirmed = await findReceipt();
      if (confirmed && !stopped) {
        stopped = true;
        resolveReceipt(confirmed);
      }
    } catch (error) {
      retryAt = Math.max(retryAt, rpcRetryAt(error));
      if (!stopped && retryAt > Date.now()) onRateLimit?.(retryAt);
      // An RPC error is not proof of failure. Keep the nonce and block bound,
      // and retry the same read-only tracking operation in the background.
    } finally {
      polling = false;
      if (!stopped) timer = setTimeout(() => void poll(), Math.max(retryAt - Date.now(), checkRequested ? 0 : pollingInterval(submittedAt)));
      checkRequested = false;
    }
  }

  void poll();
  return {
    receipt,
    check() {
      clearTimeout(timer);
      void poll();
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
  };
}

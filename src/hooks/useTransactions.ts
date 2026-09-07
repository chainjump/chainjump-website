import { useCallback, useEffect, useRef, useState } from "react";
import type { TransactionReceipt } from "viem";
import { loadPendingTransactions, removePendingTransaction, savePendingTransaction, type PendingTransaction } from "../lib/pending-transactions";
import { requireIntentCreated, requireSwapExpired } from "../lib/receipts";
import { trackTransaction, type TransactionTracker } from "../lib/transaction-tracker";

export function useTransactions(onResult: (record: PendingTransaction, receipt: TransactionReceipt, error?: unknown) => void) {
  const [pending, setPending] = useState<PendingTransaction[]>(loadPendingTransactions);
  const [storageWarning, setStorageWarning] = useState(false);
  const active = useRef(new Map<string, TransactionTracker>());
  const callback = useRef(onResult);
  callback.current = onResult;
  const mounted = useRef(true);

  const submit = useCallback((record: PendingTransaction): TransactionTracker => {
    const existing = active.current.get(record.hash);
    if (existing) return existing;
    if (!savePendingTransaction(record)) setStorageWarning(true);
    const tracker = trackTransaction({ ...record, onNonce: (nonce) => {
      record.nonce = nonce;
      if (!savePendingTransaction(record)) setStorageWarning(true);
    } });
    active.current.set(record.hash, tracker);
    setPending((current) => current.some((item) => item.hash === record.hash) ? current : [...current, record]);
    void tracker.receipt.then((receipt) => {
      if (!mounted.current || active.current.get(record.hash) !== tracker) return;
      active.current.delete(record.hash);
      let failure: unknown;
      try {
        if (record.action.kind === "intent") requireIntentCreated(receipt, record.action.terms);
        else requireSwapExpired(receipt, record.action.swapId);
      } catch (error) { failure = error; }
      if (!removePendingTransaction(record.hash)) setStorageWarning(true);
      setPending((current) => current.filter((item) => item.hash !== record.hash));
      callback.current(record, receipt, failure);
    });
    return tracker;
  }, []);

  useEffect(() => {
    mounted.current = true;
    for (const record of loadPendingTransactions()) submit(record);
    const trackers = active.current;
    return () => {
      mounted.current = false;
      for (const tracker of trackers.values()) tracker.stop();
      trackers.clear();
    };
  }, [submit]);

  return { pending, submit, storageWarning, check: () => { for (const tracker of active.current.values()) tracker.check(); } };
}

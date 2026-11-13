import { useCallback, useEffect, useRef, useState } from "react";
import type { Hash, Hex, TransactionReceipt } from "viem";

import { Brand } from "./components/Brand";
import { History } from "./components/History";
import {
  ArrowUpRightIcon,
  CheckIcon,
  NetworkGraphIcon,
  ShieldIcon,
  ZeroPercentIcon,
} from "./components/Icons";
import { IntentForm } from "./components/IntentForm";
import { TestingNotice } from "./components/TestingNotice";
import { WalletButton } from "./components/WalletButton";
import { useWallet } from "./hooks/useWallet";
import { useTransactions } from "./hooks/useTransactions";
import {
  browserWalletClient,
  prepareRefund,
  publicClient,
  readWalletNonce,
  readableWalletError,
} from "./lib/ethereum";
import { loadSwapHistory, type SwapHistory, type SwapHistorySnapshot } from "./lib/history";
import { observeMoneroNetwork, type MoneroNetworkObservation } from "./lib/monero-network";
import { observeKucoinQuote, type KucoinQuote } from "./lib/quote";
import type { PendingTransaction } from "./lib/pending-transactions";
import { rpcRetryAt } from "./lib/rpc-rate-limit";
import { DOCS_ORIGIN, MATRIX_CHAT_URL, TOR_ORIGIN } from "./lib/site";
import { IS_SEPTEMBER_DEPLOYMENT } from "./lib/contract";

type ActiveTab = "swap" | "history";
const HISTORY_REFRESH_INTERVAL_MS = 3_000;

interface Notice {
  tone: "success" | "pending" | "error";
  title: string;
  detail: string;
  hash?: Hash;
}

export default function App() {
  const wallet = useWallet();
  const [activeTab, setActiveTab] = useState<ActiveTab>(() =>
    IS_SEPTEMBER_DEPLOYMENT || window.location.hash === "#history" ? "history" : "swap",
  );
  const [testingAcknowledged, setTestingAcknowledged] = useState(false);
  const [network, setNetwork] = useState<MoneroNetworkObservation | null>(null);
  const [networkLoading, setNetworkLoading] = useState(true);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [quote, setQuote] = useState<KucoinQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(true);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [balance, setBalance] = useState<bigint | null>(null);
  const [historySnapshot, setHistorySnapshot] = useState<SwapHistorySnapshot | null>(null);
  const swaps = historySnapshot?.swaps ?? [];
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [expiringSwapId, setExpiringSwapId] = useState<Hex | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [receiptFloors, setReceiptFloors] = useState<Record<string, bigint>>({});
  const historyRequest = useRef(0);
  const balanceRequest = useRef(0);
  const [nowSeconds, setNowSeconds] = useState(() => Math.floor(Date.now() / 1_000));

  useEffect(() => {
    if (testingAcknowledged) document.getElementById("eth-amount")?.focus();
  }, [testingAcknowledged]);

  useEffect(() => {
    const interval = window.setInterval(() => setNowSeconds(Math.floor(Date.now() / 1_000)), 1_000);
    return () => window.clearInterval(interval);
  }, []);

  const refreshNetwork = useCallback(async () => {
    setNetworkLoading(true);
    setNetworkError(null);
    try {
      const observation = await observeMoneroNetwork();
      setNetwork(observation);
      return observation;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Monero network check failed.";
      setNetwork(null);
      setNetworkError(message);
      throw error;
    } finally {
      setNetworkLoading(false);
    }
  }, []);

  const refreshQuote = useCallback(async () => {
    setQuoteLoading(true);
    setQuoteError(null);
    try {
      const observation = await observeKucoinQuote();
      setQuote(observation);
      return observation;
    } catch (error) {
      const message = error instanceof Error ? error.message : "KuCoin quote failed.";
      setQuote(null);
      setQuoteError(message);
      throw error;
    } finally {
      setQuoteLoading(false);
    }
  }, []);

  useEffect(() => {
    // History needs neither Monero observations nor market quote polling.
    if (activeTab !== "swap") return;
    void refreshNetwork().catch(() => undefined);
    void refreshQuote().catch(() => undefined);
    const interval = window.setInterval(() => void refreshQuote().catch(() => undefined), 30_000);
    return () => window.clearInterval(interval);
  }, [activeTab, refreshNetwork, refreshQuote]);

  const refreshHistory = useCallback(async () => {
    const sequence = ++historyRequest.current;
    const account = wallet.account;
    if (!account || wallet.chainId !== 1) {
      setHistorySnapshot(null);
      setHistoryError(null);
      setHistoryLoading(false);
      return;
    }
    // Preserve this wallet's snapshot during refresh, never a previous wallet's.
    setHistorySnapshot((current) => current?.user.toLowerCase() === account.toLowerCase() ? current : null);
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const history = await loadSwapHistory(account);
      if (sequence === historyRequest.current) setHistorySnapshot(history);
    } catch (error) {
      if (sequence === historyRequest.current) setHistoryError(error instanceof Error ? error.message : "Ethereum history request failed.");
    } finally {
      if (sequence === historyRequest.current) setHistoryLoading(false);
    }
  }, [wallet.account, wallet.chainId]);

  const refreshBalance = useCallback(async () => {
    const sequence = ++balanceRequest.current;
    if (!wallet.account || wallet.chainId !== 1) throw new Error("Connect a wallet on Ethereum mainnet to read its balance.");
    try {
      const currentBalance = await publicClient.getBalance({ address: wallet.account });
      if (sequence === balanceRequest.current) setBalance(currentBalance);
      return currentBalance;
    } catch (error) {
      if (sequence === balanceRequest.current) setBalance(null);
      if (rpcRetryAt(error) > Date.now()) throw error;
      throw new Error("Could not refresh your ETH balance. Try again.");
    }
  }, [wallet.account, wallet.chainId]);

  const handleTransactionResult = useCallback((record: PendingTransaction, receipt: TransactionReceipt, error?: unknown) => {
    if (error) {
      setNotice({ tone: "error", title: record.action.kind === "refund" ? "Refund not completed" : "Intent not created",
        detail: readableWalletError(error), hash: receipt.transactionHash });
    } else {
      setNotice({ tone: "success", title: record.action.kind === "refund" ? "Escrow refunded" : "Intent created",
        detail: record.action.kind === "refund" ? "The contract returned the available ETH." : "Your intent is open for bids.",
        hash: receipt.transactionHash });
      setReceiptFloors((current) => ({ ...current, [record.account.toLowerCase()]:
        (current[record.account.toLowerCase()] ?? 0n) > receipt.blockNumber ? current[record.account.toLowerCase()]! : receipt.blockNumber }));
      if (record.action.kind === "intent") selectTab("history");
    }
    void refreshHistory();
    // Confirmed transactions (including reverts/cancellations) can change ETH
    // balance. This is independent of the index's regular history refreshes.
    if (wallet.chainId === 1 && record.account.toLowerCase() === wallet.account?.toLowerCase()) {
      void refreshBalance().catch(() => undefined);
    }
  }, [refreshHistory, refreshBalance, wallet.account, wallet.chainId]);
  const transactions = useTransactions(handleTransactionResult);
  const trackingPaused = nowSeconds * 1000 < transactions.retryAt;

  useEffect(() => {
    // One refresh per wallet/network or view change, not two on History startup.
    void refreshHistory();
  }, [activeTab, refreshHistory]);

  useEffect(() => {
    setBalance(null);
    // Only the Swap view needs a balance. Never tie this live RPC read to the
    // history interval, History's Refresh button, or focus while viewing History.
    const refreshVisibleBalance = () => {
      if (activeTab === "swap" && wallet.account && wallet.chainId === 1 && document.visibilityState === "visible") {
        void refreshBalance().catch(() => undefined);
      }
    };
    refreshVisibleBalance();
    document.addEventListener("visibilitychange", refreshVisibleBalance);
    window.addEventListener("focus", refreshVisibleBalance);
    return () => {
      ++balanceRequest.current; // Ignore replies from the previous wallet/view.
      document.removeEventListener("visibilitychange", refreshVisibleBalance);
      window.removeEventListener("focus", refreshVisibleBalance);
    };
  }, [activeTab, refreshBalance, wallet.account, wallet.chainId]);

  const hasActiveSwaps = swaps.some((swap) =>
    !swap.events.some(({ kind }) => kind === "settled" || kind === "expired"),
  );
  useEffect(() => {
    if (!wallet.account || wallet.chainId !== 1 || (!hasActiveSwaps && activeTab !== "history")) return;

    const refreshVisibleHistory = () => {
      if (document.visibilityState === "visible") void refreshHistory();
    };
    const interval = window.setInterval(refreshVisibleHistory, HISTORY_REFRESH_INTERVAL_MS);
    document.addEventListener("visibilitychange", refreshVisibleHistory);
    window.addEventListener("focus", refreshVisibleHistory);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshVisibleHistory);
      window.removeEventListener("focus", refreshVisibleHistory);
    };
  }, [activeTab, hasActiveSwaps, refreshHistory, wallet.account, wallet.chainId]);

  useEffect(() => {
    if (!notice || notice.tone === "pending") return;
    const timeout = window.setTimeout(() => setNotice(null), 8_000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  function selectTab(tab: ActiveTab) {
    if (IS_SEPTEMBER_DEPLOYMENT && tab === "swap") {
      window.location.assign("/#swap");
      return;
    }
    setActiveTab(tab);
    window.history.replaceState(null, "", tab === "history" ? "#history" : "#swap");
  }

  async function expireSwap(swap: SwapHistory) {
    if (expiringSwapId || transactions.pending.some((record) => record.action.kind === "refund" && record.action.swapId === swap.swapId)) return;
    if (!wallet.account || !wallet.provider) {
      await wallet.connect();
      return;
    }
    if (wallet.chainId !== 1 && !(await wallet.switchToMainnet())) return;

    setExpiringSwapId(swap.swapId);
    try {
      const { account, provider } = wallet;
      const { request, fromBlock } = await prepareRefund(provider, account, swap.swapId);
      const client = browserWalletClient(provider, account);
      const hash = await client.writeContract(request);
      transactions.submit({ hash, account, fromBlock, action: { kind: "refund", swapId: swap.swapId } },
        () => readWalletNonce(provider, account, hash));
      setNotice({ tone: "pending", title: "Refund submitted", detail: "Waiting for Ethereum confirmation.", hash });
    } catch (error) {
      setNotice({ tone: "error", title: "Refund not completed", detail: readableWalletError(error) });
    } finally {
      setExpiringSwapId(null);
    }
  }

  return (
    <div className="site-shell" id="top">
      <header className="site-header">
        <Brand />
        <nav className="site-tabs" aria-label="Primary navigation">
          <button type="button" className={activeTab === "swap" ? "active" : ""} onClick={() => selectTab("swap")}>Swap</button>
          <button type="button" className={activeTab === "history" ? "active" : ""} onClick={() => selectTab("history")}>History</button>
          <a href={DOCS_ORIGIN} target="_blank" rel="noreferrer">Docs <ArrowUpRightIcon /></a>
          <a href={MATRIX_CHAT_URL} target="_blank" rel="noreferrer">Chat <ArrowUpRightIcon /></a>
        </nav>
        <WalletButton
          account={wallet.account}
          chainId={wallet.chainId}
          connecting={wallet.connecting}
          onConnect={() => void wallet.connect()}
          onDisconnect={() => void wallet.disconnect()}
          onSwitchNetwork={() => void wallet.switchToMainnet()}
        />
      </header>

      <main className="app-main">
        <div className="main-content">
          {IS_SEPTEMBER_DEPLOYMENT || activeTab === "history" ? (
            <p className="form-message">
              {IS_SEPTEMBER_DEPLOYMENT ? "September deployment: history and refunds only. " : "Viewing the current deployment. "}
              <a href={IS_SEPTEMBER_DEPLOYMENT ? "/#history" : "/september/#history"}>
                {IS_SEPTEMBER_DEPLOYMENT ? "View current history" : "View September history and refunds"}
              </a>
            </p>
          ) : null}
          {transactions.pending.length ? (
            <div className="transaction-monitor" role="status">
              <span>{transactions.pending.length} transaction{transactions.pending.length === 1 ? "" : "s"} awaiting confirmation. {trackingPaused
                ? `Request limit reached. Confirmation checks resume after ${new Date(transactions.retryAt).toLocaleString()}.`
                : "Monitoring continues independently of your wallet connection."}</span>
              <button type="button" onClick={transactions.check} disabled={trackingPaused}>Check again</button>
              {transactions.pending.map((record) => <a key={record.hash} href={`https://etherscan.io/tx/${record.hash}`} target="_blank" rel="noreferrer">View {record.action.kind === "refund" ? "refund" : "intent"}</a>)}
            </div>
          ) : null}
          {transactions.storageWarning ? <p className="form-message error" role="alert">Browser storage is unavailable. Keep this page open while confirmation is pending.</p> : null}
          <div className={activeTab === "history" ? "widget-frame history-frame" : "widget-frame"}>
            {/* Keep pending intent state when navigating between tabs. */}
            <div hidden={activeTab !== "swap"} inert={!testingAcknowledged}>
              <IntentForm
                account={wallet.account}
                chainId={wallet.chainId}
                provider={wallet.provider}
                balance={balance}
                systemError={wallet.error}
                network={network}
                networkLoading={networkLoading}
                networkError={networkError}
                quote={quote}
                quoteLoading={quoteLoading}
                quoteError={quoteError}
                refreshBalance={refreshBalance}
                refreshNetwork={refreshNetwork}
                refreshQuote={refreshQuote}
                connectWallet={wallet.connect}
                switchNetwork={wallet.switchToMainnet}
                onSubmitted={transactions.submit}
                restoredIntentPending={transactions.pending.some((record) => record.action.kind === "intent" && record.account.toLowerCase() === wallet.account?.toLowerCase())}
              />
            </div>
            {activeTab === "history" ? (
              <History
                account={wallet.account}
                swaps={swaps}
                loading={historyLoading && historySnapshot === null}
                error={historyError}
                nowSeconds={nowSeconds}
                chainTimestamp={historySnapshot?.blockTimestamp ?? 0}
                expiringSwapId={expiringSwapId}
                pendingRefundIds={transactions.pending.flatMap((record) => record.action.kind === "refund" ? [record.action.swapId] : [])}
                indexedBlock={historySnapshot?.blockNumber}
                indexStale={Boolean(historySnapshot && (historySnapshot.stale || nowSeconds * 1000 - historySnapshot.indexedAt > 60_000 ||
                  nowSeconds - historySnapshot.blockTimestamp > 120 || historySnapshot.blockNumber < (receiptFloors[wallet.account?.toLowerCase() ?? ""] ?? 0n)))}
                onConnect={() => void wallet.connect()}
                onRefresh={refreshHistory}
                onExpire={(swap) => void expireSwap(swap)}
                onCreate={() => selectTab("swap")}
              />
            ) : null}
          </div>

          {activeTab === "swap" ? (
            <section className="benefits" aria-label="Why Chainjump">
              <div className="benefit">
                <span className="benefit-icon"><NetworkGraphIcon /></span>
                <div>
                  <h2>Decentralized</h2>
                  <p>Swaps occur entirely on-chain and are enforced by smart contracts</p>
                </div>
              </div>
              <div className="benefit">
                <span className="benefit-icon"><ZeroPercentIcon /></span>
                <div>
                  <h2>Zero protocol fees</h2>
                  <p>Solver quotes include their own pricing. Completion time depends on auctions, confirmations, and proving.</p>
                </div>
              </div>
              <div className="benefit">
                <span className="benefit-icon"><ShieldIcon /></span>
                <div>
                  <h2>Refund deadlines</h2>
                  <p>Unsettled swaps become refundable after their deadlines. Refunds require an Ethereum transaction.</p>
                </div>
              </div>
            </section>
          ) : null}
        </div>
      </main>

      <section className="docs-prompt" aria-labelledby="docs-prompt-title">
        <h2 id="docs-prompt-title">Learn how it works</h2>
        <div className="resource-links">
          <a href={DOCS_ORIGIN} target="_blank" rel="noreferrer">Docs <ArrowUpRightIcon /></a>
          <a href="https://github.com/chainjump" target="_blank" rel="noreferrer">GitHub <ArrowUpRightIcon /></a>
          <a href={TOR_ORIGIN} target="_blank" rel="noreferrer">Tor mirror <ArrowUpRightIcon /></a>
          <a href={MATRIX_CHAT_URL} target="_blank" rel="noreferrer">Matrix chat <ArrowUpRightIcon /></a>
          <a href="https://x.com/chainjump_org" target="_blank" rel="noreferrer">Twitter <ArrowUpRightIcon /></a>
        </div>
      </section>

      {activeTab === "swap" && !testingAcknowledged ? (
        <TestingNotice
          onContinue={() => setTestingAcknowledged(true)}
          onHistory={() => selectTab("history")}
        />
      ) : null}

      {notice ? (
        <aside className={`toast ${notice.tone}`} role="status" aria-live="polite">
          <span className="toast-icon">{notice.tone === "success" ? <CheckIcon /> : notice.tone === "error" ? "!" : <span className="button-spinner dark" />}</span>
          <div>
            <strong>{notice.title}</strong>
            <p>{notice.detail}</p>
            {notice.hash ? <a href={`https://etherscan.io/tx/${notice.hash}`} target="_blank" rel="noreferrer">View on Etherscan <ArrowUpRightIcon /></a> : null}
          </div>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notification">×</button>
        </aside>
      ) : null}
    </div>
  );
}

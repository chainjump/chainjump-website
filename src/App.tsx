import { useCallback, useEffect, useMemo, useState } from "react";
import type { Hash, Hex } from "viem";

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
import { WalletButton } from "./components/WalletButton";
import { useWallet } from "./hooks/useWallet";
import { CHAINJUMP_ABI, CONTRACT_ADDRESS } from "./lib/contract";
import {
  attestDeployment,
  browserWalletClient,
  publicClient,
  readableWalletError,
} from "./lib/ethereum";
import { loadSwapHistory, type SwapHistory, type SwapHistorySnapshot } from "./lib/history";
import { observeMoneroNetwork, type MoneroNetworkObservation } from "./lib/monero-network";
import { observeKucoinQuote, type KucoinQuote } from "./lib/quote";
import { requireSwapExpired } from "./lib/receipts";

type ActiveTab = "swap" | "history";
const HISTORY_REFRESH_INTERVAL_MS = 12_000;

interface Notice {
  tone: "success" | "pending" | "error";
  title: string;
  detail: string;
  hash?: Hash;
}

export default function App() {
  const wallet = useWallet();
  const [activeTab, setActiveTab] = useState<ActiveTab>(() =>
    window.location.hash === "#history" ? "history" : "swap",
  );
  const [contractReady, setContractReady] = useState(false);
  const [deploymentError, setDeploymentError] = useState<string | null>(null);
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
  const [nowSeconds, setNowSeconds] = useState(() => Math.floor(Date.now() / 1_000));

  useEffect(() => {
    const interval = window.setInterval(() => setNowSeconds(Math.floor(Date.now() / 1_000)), 1_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    let active = true;
    void attestDeployment()
      .then(() => {
        if (!active) return;
        setContractReady(true);
        setDeploymentError(null);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setContractReady(false);
        setDeploymentError(error instanceof Error ? error.message : "Contract verification failed.");
      });
    return () => {
      active = false;
    };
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
    void refreshNetwork().catch(() => undefined);
  }, [refreshNetwork]);

  useEffect(() => {
    void refreshQuote().catch(() => undefined);
    const interval = window.setInterval(() => void refreshQuote().catch(() => undefined), 30_000);
    return () => window.clearInterval(interval);
  }, [refreshQuote]);

  const refreshHistory = useMemo(() => {
    let inFlight: Promise<void> | null = null;
    let cachedHistory: SwapHistorySnapshot | undefined;
    async function readHistory() {
      if (!wallet.account || wallet.chainId !== 1) {
        setHistorySnapshot(null);
        setBalance(null);
        setHistoryError(null);
        return;
      }
      setHistoryLoading(true);
      setHistoryError(null);
      try {
        const [history, currentBalance] = await Promise.allSettled([
          loadSwapHistory(wallet.account, cachedHistory),
          publicClient.getBalance({ address: wallet.account }),
        ]);
        if (history.status === "rejected") throw history.reason;
        cachedHistory = history.value;
        if (currentBalance.status === "rejected") throw currentBalance.reason;
        setHistorySnapshot(history.value);
        setBalance(currentBalance.value);
      } catch (error) {
        setHistoryError(error instanceof Error ? error.message : "Ethereum history request failed.");
      } finally {
        setHistoryLoading(false);
      }
    }

    // Automatic, manual, and confirmation refreshes share the current read;
    // slow RPC responses must not create overlapping polling requests.
    return () => {
      inFlight ??= readHistory().finally(() => { inFlight = null; });
      return inFlight;
    };
  }, [wallet.account, wallet.chainId]);

  useEffect(() => {
    if (!wallet.account || wallet.chainId !== 1) {
      setHistorySnapshot(null);
      setBalance(null);
      return;
    }
    void refreshHistory();
  }, [refreshHistory, wallet.account, wallet.chainId]);

  useEffect(() => {
    if (activeTab === "history" && wallet.account && wallet.chainId === 1) {
      void refreshHistory();
    }
  }, [activeTab, refreshHistory, wallet.account, wallet.chainId]);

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
    setActiveTab(tab);
    window.history.replaceState(null, "", tab === "history" ? "#history" : "#swap");
  }

  async function handleCreated(hash: Hash, swapId: Hex) {
    setNotice({
      tone: "success",
      title: "Intent created",
      detail: `Swap ${swapId.slice(0, 10)}… is open for bids.`,
      hash,
    });
    selectTab("history");
    await refreshHistory();
  }

  async function expireSwap(swap: SwapHistory) {
    if (!wallet.account || !wallet.provider) {
      await wallet.connect();
      return;
    }
    if (wallet.chainId !== 1 && !(await wallet.switchToMainnet())) return;

    setExpiringSwapId(swap.swapId);
    try {
      const { request } = await publicClient.simulateContract({
        account: wallet.account,
        address: CONTRACT_ADDRESS,
        abi: CHAINJUMP_ABI,
        functionName: "expire",
        args: [swap.swapId],
      });
      const client = browserWalletClient(wallet.provider, wallet.account);
      const hash = await client.writeContract(request);
      setNotice({ tone: "pending", title: "Refund submitted", detail: "Waiting for Ethereum confirmation.", hash });
      const receipt = await publicClient.waitForTransactionReceipt({
        hash,
        confirmations: 1,
        timeout: 180_000,
        onReplaced: ({ transactionReceipt }) => setNotice({
          tone: "pending",
          title: "Refund submitted",
          detail: "Checking the confirmed transaction.",
          hash: transactionReceipt.transactionHash,
        }),
      });
      requireSwapExpired(receipt, swap.swapId);
      setNotice({
        tone: "success",
        title: "Escrow refunded",
        detail: "The contract returned the available ETH.",
        hash: receipt.transactionHash,
      });
      await refreshHistory();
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
          <a href="https://docs.chainjump.org" target="_blank" rel="noreferrer">Docs <ArrowUpRightIcon /></a>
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
          <div className={activeTab === "history" ? "widget-frame history-frame" : "widget-frame"}>
            {/* Keep pending intent state when navigating between tabs. */}
            <div hidden={activeTab !== "swap"}>
              <IntentForm
                account={wallet.account}
                chainId={wallet.chainId}
                provider={wallet.provider}
                balance={balance}
                contractReady={contractReady}
                systemError={deploymentError ?? wallet.error}
                network={network}
                networkLoading={networkLoading}
                networkError={networkError}
                quote={quote}
                quoteLoading={quoteLoading}
                quoteError={quoteError}
                refreshNetwork={refreshNetwork}
                refreshQuote={refreshQuote}
                connectWallet={wallet.connect}
                switchNetwork={wallet.switchToMainnet}
                onCreated={handleCreated}
              />
            </div>
            {activeTab === "history" ? (
              <History
                account={wallet.account}
                swaps={swaps}
                loading={historyLoading}
                error={historyError}
                nowSeconds={nowSeconds}
                chainTimestamp={historySnapshot?.blockTimestamp ?? 0}
                expiringSwapId={expiringSwapId}
                onConnect={() => void wallet.connect()}
                onRefresh={() => void refreshHistory()}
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
                  <p>Swaps occur entirely on-chain and are enforced by smart contracts.</p>
                </div>
              </div>
              <div className="benefit">
                <span className="benefit-icon"><ZeroPercentIcon /></span>
                <div>
                  <h2>Fast and free</h2>
                  <p>Receive XMR in under two minutes with zero protocol fees</p>
                </div>
              </div>
              <div className="benefit">
                <span className="benefit-icon"><ShieldIcon /></span>
                <div>
                  <h2>No freezes</h2>
                  <p>Architecturally impossible for your funds to be held hostage</p>
                </div>
              </div>
            </section>
          ) : null}
        </div>
      </main>

      <section className="docs-prompt" aria-labelledby="docs-prompt-title">
        <h2 id="docs-prompt-title">Learn how it works</h2>
        <div className="resource-links">
          <a href="https://docs.chainjump.org" target="_blank" rel="noreferrer">Docs <ArrowUpRightIcon /></a>
          <a href="https://github.com/chainjumper" target="_blank" rel="noreferrer">GitHub <ArrowUpRightIcon /></a>
        </div>
      </section>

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

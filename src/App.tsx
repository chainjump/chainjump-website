import { useCallback, useEffect, useState } from "react";
import type { Hash, Hex } from "viem";

import { Brand } from "./components/Brand";
import { History } from "./components/History";
import { ArrowRightIcon, ArrowUpRightIcon, CheckIcon, ShieldIcon } from "./components/Icons";
import { IntentForm } from "./components/IntentForm";
import { WalletButton } from "./components/WalletButton";
import { useWallet } from "./hooks/useWallet";
import { CHAINJUMP_ABI, CONTRACT_ADDRESS, CONTRACT_URL } from "./lib/contract";
import {
  attestDeployment,
  browserWalletClient,
  publicClient,
  readableWalletError,
  type DeploymentAttestation,
} from "./lib/ethereum";
import { loadSwapHistory, type SwapHistory } from "./lib/history";
import { observeMoneroNetwork, type MoneroNetworkObservation } from "./lib/monero-network";

interface Notice {
  tone: "success" | "pending" | "error";
  title: string;
  detail: string;
  hash?: Hash;
}

export default function App() {
  const wallet = useWallet();
  const [deployment, setDeployment] = useState<DeploymentAttestation | null>(null);
  const [deploymentError, setDeploymentError] = useState<string | null>(null);
  const [network, setNetwork] = useState<MoneroNetworkObservation | null>(null);
  const [networkLoading, setNetworkLoading] = useState(true);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [balance, setBalance] = useState<bigint | null>(null);
  const [swaps, setSwaps] = useState<SwapHistory[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [expiringSwapId, setExpiringSwapId] = useState<Hex | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [nowSeconds, setNowSeconds] = useState(() => Math.floor(Date.now() / 1_000));
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    const interval = window.setInterval(() => setNowSeconds(Math.floor(Date.now() / 1_000)), 1_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    let active = true;
    void attestDeployment()
      .then((attestation) => {
        if (!active) return;
        setDeployment(attestation);
        setDeploymentError(null);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setDeploymentError(error instanceof Error ? error.message : "Deployment verification failed.");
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
      setNetworkError(message);
      throw error;
    } finally {
      setNetworkLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshNetwork().catch(() => undefined);
  }, [refreshNetwork]);

  const refreshHistory = useCallback(async () => {
    if (!wallet.account || wallet.chainId !== 1) {
      setSwaps([]);
      setHistoryError(null);
      return;
    }
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const [history, currentBalance] = await Promise.all([
        loadSwapHistory(wallet.account),
        publicClient.getBalance({ address: wallet.account }),
      ]);
      setSwaps(history);
      setBalance(currentBalance);
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : "Ethereum history request failed.");
    } finally {
      setHistoryLoading(false);
    }
  }, [wallet.account, wallet.chainId]);

  useEffect(() => {
    if (!wallet.account || wallet.chainId !== 1) {
      setSwaps([]);
      setBalance(null);
      return;
    }
    void refreshHistory();
  }, [refreshHistory, wallet.account, wallet.chainId]);

  useEffect(() => {
    if (!notice || notice.tone === "pending") return;
    const timeout = window.setTimeout(() => setNotice(null), 8_000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  async function handleCreated(hash: Hash, swapId: Hex | null) {
    setNotice({
      tone: "success",
      title: "Intent created",
      detail: swapId ? `Swap ${swapId.slice(0, 10)}… is now open for bids.` : "Your intent is now open for bids.",
      hash,
    });
    await refreshHistory();
    window.location.hash = "activity";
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
      setNotice({
        tone: "pending",
        title: "Refund submitted",
        detail: "Waiting for Ethereum confirmation.",
        hash,
      });
      const receipt = await publicClient.waitForTransactionReceipt({
        hash,
        confirmations: 1,
        timeout: 180_000,
      });
      if (receipt.status !== "success") throw new Error("The refund transaction reverted.");
      setNotice({
        tone: "success",
        title: "Escrow refunded",
        detail: "The contract returned the available ETH to the intent creator.",
        hash,
      });
      await refreshHistory();
    } catch (error) {
      setNotice({
        tone: "error",
        title: "Refund not completed",
        detail: readableWalletError(error),
      });
    } finally {
      setExpiringSwapId(null);
    }
  }

  const deploymentHealthy = Boolean(deployment && !deploymentError);
  const walletError = wallet.error;

  return (
    <div className="site-shell" id="top">
      <header className="site-header">
        <Brand />
        <nav className={mobileNavOpen ? "site-nav open" : "site-nav"} aria-label="Primary navigation">
          <a href="#swap" onClick={() => setMobileNavOpen(false)}>Swap</a>
          <a href="#activity" onClick={() => setMobileNavOpen(false)}>Activity</a>
          <a href="https://docs.chainjump.org" target="_blank" rel="noreferrer">Docs <ArrowUpRightIcon /></a>
        </nav>
        <div className="header-actions">
          <div className={deploymentHealthy ? "network-chip ready" : "network-chip"}>
            <span />
            {deploymentHealthy ? "Ethereum mainnet" : "Verifying contract"}
          </div>
          <WalletButton
            account={wallet.account}
            chainId={wallet.chainId}
            connecting={wallet.connecting}
            onConnect={() => void wallet.connect()}
            onSwitchNetwork={() => void wallet.switchToMainnet()}
          />
          <button className="mobile-menu" type="button" aria-expanded={mobileNavOpen} aria-label="Toggle navigation" onClick={() => setMobileNavOpen((open) => !open)}>
            <span /><span />
          </button>
        </div>
      </header>

      <main>
        <section className="hero-section">
          <div className="hero-copy">
            <div className="experimental-pill"><span /> Experimental mainnet protocol</div>
            <h1>From open rails<br />to <em>private money.</em></h1>
            <p className="hero-lede">Escrow ETH. Let solvers compete for your swap. Receive XMR at the address you control—without a custodian in the middle.</p>
            <div className="hero-actions">
              <a className="primary-link" href="#swap">Create an intent <ArrowRightIcon /></a>
              <a className="text-link" href="https://docs.chainjump.org" target="_blank" rel="noreferrer">Read the protocol <ArrowUpRightIcon /></a>
            </div>
            <div className="protocol-stats" aria-label="Protocol facts">
              <div><strong>61s</strong><span>Open auction</span></div>
              <div><strong>5%</strong><span>Solver bond</span></div>
              <div><strong>SP1</strong><span>Proof settlement</span></div>
            </div>
          </div>

          <div className="hero-form-wrap">
            <div className="orbit-art" aria-hidden="true">
              <div className="orbit orbit-one"><i /><i /><i /></div>
              <div className="orbit orbit-two"><i /><i /></div>
              <span className="orbit-core" />
            </div>
            <IntentForm
              account={wallet.account}
              chainId={wallet.chainId}
              provider={wallet.provider}
              balance={balance}
              contractReady={deploymentHealthy}
              network={network}
              networkLoading={networkLoading}
              networkError={networkError}
              refreshNetwork={refreshNetwork}
              connectWallet={wallet.connect}
              switchNetwork={wallet.switchToMainnet}
              onCreated={handleCreated}
            />
          </div>
        </section>

        {deploymentError || walletError ? (
          <div className="global-alert" role="alert">
            <ShieldIcon />
            <div><strong>{deploymentError ? "Contract verification failed" : "Wallet request failed"}</strong><span>{deploymentError ?? walletError}</span></div>
          </div>
        ) : null}

        <section className="flow-section" aria-labelledby="flow-title">
          <div className="section-heading compact">
            <div>
              <span className="eyebrow">How it moves</span>
              <h2 id="flow-title">One intent. Three transitions.</h2>
            </div>
            <a href="https://docs.chainjump.org" target="_blank" rel="noreferrer">Protocol details <ArrowUpRightIcon /></a>
          </div>
          <div className="flow-grid">
            <article>
              <span className="flow-number">01</span>
              <div className="flow-icon escrow-icon"><span>Ξ</span></div>
              <h3>Fund the intent</h3>
              <p>Your ETH enters the immutable mainnet contract with the minimum XMR quote and exact payment terms.</p>
            </article>
            <article>
              <span className="flow-number">02</span>
              <div className="flow-icon bid-icon"><i /><i /><i /></div>
              <h3>Solvers compete</h3>
              <p>A 61-second highest-XMR auction selects a bonded solver. Better bids replace the current leader.</p>
            </article>
            <article>
              <span className="flow-number">03</span>
              <div className="flow-icon proof-icon"><CheckIcon /></div>
              <h3>Proof settles ETH</h3>
              <p>The winning solver pays XMR, proves the payment and RandomX work in SP1, then receives the escrow.</p>
            </article>
          </div>
        </section>

        <History
          account={wallet.account}
          swaps={swaps}
          loading={historyLoading}
          error={historyError}
          nowSeconds={nowSeconds}
          expiringSwapId={expiringSwapId}
          onConnect={() => void wallet.connect()}
          onRefresh={() => void refreshHistory()}
          onExpire={(swap) => void expireSwap(swap)}
        />

        <section className="security-section">
          <div className="security-symbol"><ShieldIcon /></div>
          <div>
            <span className="eyebrow">Know the boundary</span>
            <h2>Proof-backed does not mean risk-free.</h2>
          </div>
          <p>Chainjump verifies a payment-shaped Monero transaction, inclusion commitment, and chosen-key RandomX target hit. It does not prove Monero canonical-chain membership and has not been represented as production-safe.</p>
          <a href="https://docs.chainjump.org" target="_blank" rel="noreferrer">Review security assumptions <ArrowUpRightIcon /></a>
        </section>
      </main>

      <footer className="site-footer">
        <div className="footer-main">
          <Brand />
          <p>A bonded, intent-based route<br />from Ethereum to Monero.</p>
        </div>
        <div className="footer-links">
          <div><strong>Protocol</strong><a href="https://docs.chainjump.org">Documentation</a><a href={CONTRACT_URL}>Mainnet contract</a></div>
          <div><strong>Source</strong><a href="https://github.com/chainjump/chainjump">Core protocol</a><a href="https://github.com/chainjump/chainjump-solver">Solver</a></div>
        </div>
        <div className="footer-bottom">
          <span>Experimental software · Use at your own risk</span>
          <span>{deployment ? `${deployment.intentCounter.toString()} mainnet intents observed` : "Ethereum mainnet"}</span>
        </div>
      </footer>

      {notice ? (
        <aside className={`toast ${notice.tone}`} role="status" aria-live="polite">
          <span className="toast-icon">{notice.tone === "success" ? <CheckIcon /> : notice.tone === "error" ? "!" : <span className="button-spinner dark" />}</span>
          <div><strong>{notice.title}</strong><p>{notice.detail}</p>{notice.hash ? <a href={`https://etherscan.io/tx/${notice.hash}`} target="_blank" rel="noreferrer">View on Etherscan <ArrowUpRightIcon /></a> : null}</div>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notification">×</button>
        </aside>
      ) : null}
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import {
  stringToHex,
  type Address,
  type Hash,
} from "viem";

import { formatEthAmount, formatInteger, formatXmrAmount, parseEthAmount } from "../lib/amounts";
import { CHAINJUMP_ABI, CONTRACT_ADDRESS, EXPECTED_DEPLOYMENT } from "../lib/contract";
import {
  browserWalletClient,
  estimateMaximumIntentValue,
  publicClient,
  readableWalletError,
} from "../lib/ethereum";
import { validateMoneroAddress, type MoneroAddressKind } from "../lib/monero";
import {
  moneroObservationIsFresh,
  MONERO_NODES,
  type MoneroNetworkObservation,
} from "../lib/monero-network";
import {
  calculateMaximumIntentEth,
  calculateMinimumXmr,
  calculatePreviewXmr,
  FIXED_XMR_DEDUCTION,
  formatKrakenRate,
  INTENT_LIMIT_MESSAGE,
  parseSlippageBps,
  quoteIsFresh,
  requireIntentWithinLimit,
  type KrakenQuote,
} from "../lib/quote";
import { requireIntentCreated, type IntentTerms } from "../lib/receipts";
import type { TransactionTracker } from "../lib/transaction-tracker";
import type { PendingTransactionSubmission } from "../lib/pending-transactions";
import { rpcRetryAt } from "../lib/rpc-rate-limit";
import {
  ArrowRightIcon,
  CheckIcon,
  EthereumIcon,
  GearIcon,
  MoneroIcon,
  RefreshIcon,
} from "./Icons";

const WINDOW_OPTIONS = [
  { value: 7_200, label: "2 hours" },
  { value: 21_600, label: "6 hours" },
  { value: 43_200, label: "12 hours" },
  { value: 86_400, label: "24 hours" },
] as const;

const SLIPPAGE_OPTIONS = [
  { value: "0.5", basisPoints: 50 },
  { value: "1", basisPoints: 100 },
  { value: "1.5", basisPoints: 150 },
  { value: "2", basisPoints: 200 },
] as const;
const DIFFICULTY_OPTIONS = [1, 2, EXPECTED_DEPLOYMENT.maximumDifficultyMultiplier] as const;
const CONFIRMATION_UI_TIMEOUT_MS = 180_000;
const INSUFFICIENT_BALANCE_MESSAGE = "Amount exceeds the connected ETH balance.";
const MINIMUM_ABOVE_PREVIEW_WARNING = "Your minimum exceeds the estimated solver bid. This intent may receive no bids; consider increasing slippage.";

interface ReviewSnapshot extends IntentTerms {
  difficultyMultiplier: number;
  slippageBps: number;
  networkObservedAt: number;
  quote: KrakenQuote;
}

interface IntentFormProps {
  account: Address | null;
  chainId: number | null;
  provider?: EthereumProvider;
  balance: bigint | null;
  systemError: string | null;
  network: MoneroNetworkObservation | null;
  networkLoading: boolean;
  networkError: string | null;
  quote: KrakenQuote | null;
  quoteLoading: boolean;
  quoteError: string | null;
  refreshBalance: () => Promise<bigint>;
  refreshNetwork: () => Promise<MoneroNetworkObservation>;
  refreshQuote: () => Promise<KrakenQuote>;
  connectWallet: () => Promise<Address | null>;
  switchNetwork: () => Promise<boolean>;
  onSubmitted: (record: PendingTransactionSubmission) => TransactionTracker;
  restoredIntentPending: boolean;
}

function validationError(action: () => unknown): string | null {
  try {
    action();
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : "Invalid value.";
  }
}

function formatSlippage(basisPoints: number): string {
  const whole = Math.floor(basisPoints / 100);
  const fraction = basisPoints % 100;
  return fraction ? `${whole}.${fraction.toString().padStart(2, "0").replace(/0$/, "")}%` : `${whole}%`;
}

function SettingsDialog({
  slippageInput,
  settlementWindow,
  difficultyMultiplier,
  network,
  networkLoading,
  networkError,
  onSlippage,
  onSettlementWindow,
  onDifficultyMultiplier,
  onRefreshNetwork,
  onClose,
}: {
  slippageInput: string;
  settlementWindow: number;
  difficultyMultiplier: number;
  network: MoneroNetworkObservation | null;
  networkLoading: boolean;
  networkError: string | null;
  onSlippage: (value: string) => void;
  onSettlementWindow: (value: number) => void;
  onDifficultyMultiplier: (value: number) => void;
  onRefreshNetwork: () => void;
  onClose: () => void;
}) {
  const [draftSlippageInput, setDraftSlippageInput] = useState(slippageInput);
  const draftSlippage = useMemo(() => {
    try {
      return { basisPoints: parseSlippageBps(draftSlippageInput), error: null };
    } catch (error) {
      return {
        basisPoints: null,
        error: error instanceof Error ? error.message : "Invalid slippage.",
      };
    }
  }, [draftSlippageInput]);
  const lowSlippage = draftSlippage.basisPoints !== null && draftSlippage.basisPoints < 150;

  function closeSettings() {
    if (draftSlippage.basisPoints !== null) onSlippage(draftSlippageInput);
    onClose();
  }

  function resetInvalidSlippage() {
    if (draftSlippage.basisPoints === null) setDraftSlippageInput(slippageInput);
  }

  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={closeSettings}>
      <section
        className="settings-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="dialog-heading">
          <div>
            <span className="eyebrow">Swap configuration</span>
            <h2 id="settings-title">Settings</h2>
          </div>
          <button className="dialog-close" type="button" onClick={closeSettings} aria-label="Close settings">×</button>
        </div>

        <fieldset className="settings-group">
          <legend>Maximum slippage</legend>
          <div className="segmented-options slippage-options">
            {SLIPPAGE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={draftSlippage.basisPoints === option.basisPoints}
                className={draftSlippage.basisPoints === option.basisPoints ? "active" : ""}
                onClick={() => setDraftSlippageInput(option.value)}
              >
                {option.value}%
              </button>
            ))}
          </div>
          <label className={draftSlippage.error ? "slippage-input error" : "slippage-input"}>
            <span className="slippage-caption">Custom</span>
            <input
              inputMode="decimal"
              autoComplete="off"
              value={draftSlippageInput}
              onChange={(event) => setDraftSlippageInput(event.target.value)}
              onBlur={resetInvalidSlippage}
              aria-label="Custom slippage"
              aria-invalid={Boolean(draftSlippage.error)}
            />
            <span className="slippage-unit">%</span>
          </label>
          <p>{draftSlippage.error ?? `Applied to the fair-market value, then ${formatXmrAmount(FIXED_XMR_DEDUCTION)} XMR is deducted to calculate the onchain minimum.`}</p>
          {lowSlippage ? (
            <p className="slippage-warning" role="alert">
              Transactions may not complete if slippage is less than 1.5%.
            </p>
          ) : null}
        </fieldset>

        <fieldset className="settings-group">
          <legend>Settlement time</legend>
          <div className="segmented-options">
            {WINDOW_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={settlementWindow === option.value}
                className={settlementWindow === option.value ? "active" : ""}
                onClick={() => onSettlementWindow(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="settings-group">
          <legend>RandomX difficulty</legend>
          <div className="segmented-options compact-options">
            {DIFFICULTY_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={difficultyMultiplier === option}
                className={difficultyMultiplier === option ? "active" : ""}
                onClick={() => onDifficultyMultiplier(option)}
              >
                {option}×
              </button>
            ))}
          </div>
          <div className={networkError ? "network-setting error" : "network-setting"}>
            <span className={network && !networkError ? "status-dot connected" : "status-dot"} />
            <div>
              <strong>{networkLoading ? "Reading Monero…" : networkError ? "Monero unavailable" : "Monero network"}</strong>
              <small>
                {network
                  ? `Height ${formatInteger(network.minimumPaymentHeight)} · ${network.sources.length}/${MONERO_NODES.length} nodes`
                  : networkError ?? "Waiting for independent nodes"}
              </small>
            </div>
            <button type="button" onClick={onRefreshNetwork} disabled={networkLoading} aria-label="Refresh Monero network state">
              <RefreshIcon className={networkLoading ? "spinning" : ""} />
            </button>
          </div>
          <p>
            {network
              ? `Contract threshold: ${formatInteger(network.networkDifficulty * BigInt(difficultyMultiplier))}`
              : "Difficulty is fixed from a fresh network reading before review."}
          </p>
        </fieldset>

        <button className="primary-button" type="button" onClick={closeSettings}>Done</button>
      </section>
    </div>
  );
}

function ReviewDialog({
  snapshot,
  account,
  submitting,
  transactionHash,
  submitError,
  risksApproved,
  onRisksApproved,
  onClose,
  onSubmit,
}: {
  snapshot: ReviewSnapshot;
  account: Address;
  submitting: boolean;
  transactionHash: Hash | null;
  submitError: string | null;
  risksApproved: boolean;
  onRisksApproved: (checked: boolean) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const estimatedXmr = calculatePreviewXmr(snapshot.ethPrincipal, snapshot.quote);

  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={submitting ? undefined : onClose}>
      <section
        className="review-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="review-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="dialog-heading">
          <div>
            <h2 id="review-title">You're swapping</h2>
          </div>
          <button className="dialog-close" type="button" onClick={onClose} disabled={submitting} aria-label="Close review">×</button>
        </div>

        <div className="review-route" role="group" aria-label="Swap summary">
          <strong>{formatEthAmount(snapshot.ethPrincipal, 18)} ETH</strong>
          <div className="review-output">
            <ArrowRightIcon />
            <dl className="review-received">
              <div className="review-estimate">
                <dt>Estimated amount received</dt>
                <dd>{formatXmrAmount(estimatedXmr)} XMR</dd>
              </div>
              <div className="review-minimum">
                <dt>Min received</dt>
                <dd>{formatXmrAmount(snapshot.minimumXmrAmount)} XMR</dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="review-quote">
          <span>Kraken fair market</span>
          <strong>1 ETH = {formatKrakenRate(snapshot.quote)} XMR</strong>
          <span>
            {formatSlippage(snapshot.slippageBps)} slippage applied<br />
            {formatXmrAmount(FIXED_XMR_DEDUCTION)} XMR fixed deduction
          </span>
        </div>

        {snapshot.minimumXmrAmount > estimatedXmr ? (
          <p className="form-message warning" role="alert">{MINIMUM_ABOVE_PREVIEW_WARNING}</p>
        ) : null}

        <dl className="review-details">
          <div><dt>Recipient</dt><dd title={snapshot.recipientAddress}>{snapshot.recipientAddress.slice(0, 12)}…{snapshot.recipientAddress.slice(-12)}</dd></div>
          <div><dt>Wallet</dt><dd>{account.slice(0, 8)}…{account.slice(-6)}</dd></div>
        </dl>

        <label className="approval-row">
          <input type="checkbox" checked={risksApproved} onChange={(event) => onRisksApproved(event.target.checked)} disabled={submitting || Boolean(transactionHash)} />
          <span className="custom-check"><CheckIcon /></span>
          <span>I understand the recipient address is public on Ethereum and Chainjump is experimental.</span>
        </label>

        {submitError ? <p className="form-message error" role="alert">{submitError}</p> : null}
        {transactionHash ? (
          <p className="form-message pending" role="status">
            {submitting
              ? "Transaction submitted. Waiting for confirmation…"
              : "Monitoring continues in the background. Check again to update its status."}
            <a href={`https://etherscan.io/tx/${transactionHash}`} target="_blank" rel="noreferrer">View transaction</a>
          </p>
        ) : null}

        <button className="primary-button review-submit" type="button" disabled={submitting || (!transactionHash && !risksApproved)} onClick={onSubmit}>
          {submitting
            ? (transactionHash ? "Confirming on Ethereum…" : "Confirm in wallet…")
            : transactionHash
              ? "Check again"
              : `Create intent · ${formatEthAmount(snapshot.ethPrincipal, 18)} ETH`}
          {!submitting ? <ArrowRightIcon /> : <span className="button-spinner" />}
        </button>
      </section>
    </div>
  );
}

export function IntentForm({
  account,
  chainId,
  provider,
  balance,
  systemError,
  network,
  networkLoading,
  networkError,
  quote,
  quoteLoading,
  quoteError,
  refreshBalance,
  refreshNetwork,
  refreshQuote,
  connectWallet,
  switchNetwork,
  onSubmitted,
  restoredIntentPending,
}: IntentFormProps) {
  const [ethAmount, setEthAmount] = useState("");
  const [recipientAddress, setRecipientAddress] = useState("");
  const [slippageInput, setSlippageInput] = useState("1.5");
  const [settlementWindow, setSettlementWindow] = useState(86_400);
  const [difficultyMultiplier, setDifficultyMultiplier] = useState(1);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewSnapshot, setReviewSnapshot] = useState<ReviewSnapshot | null>(null);
  const [risksApproved, setRisksApproved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submissionInFlight = useRef(false);
  const pendingTransaction = useRef<TransactionTracker | null>(null);
  const confirmationTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mounted = useRef(true);
  const [transactionHash, setTransactionHash] = useState<Hash | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [maximumLoading, setMaximumLoading] = useState(false);
  const [maximumError, setMaximumError] = useState<string | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      // The application-level monitor survives component/tab/wallet changes.
      pendingTransaction.current = null;
      clearTimeout(confirmationTimer.current);
    };
  }, []);

  const ethError = useMemo(
    () => (ethAmount ? validationError(() => parseEthAmount(ethAmount)) : null),
    [ethAmount],
  );
  const addressResult = useMemo(() => {
    if (!recipientAddress) return { error: null, kind: null as MoneroAddressKind | null };
    try {
      return { error: null, kind: validateMoneroAddress(recipientAddress).kind };
    } catch (error) {
      return { error: error instanceof Error ? error.message : "Invalid Monero address.", kind: null };
    }
  }, [recipientAddress]);
  const parsedEth = !ethError && ethAmount ? parseEthAmount(ethAmount) : null;
  const insufficientBalance = parsedEth !== null && balance !== null && parsedEth > balance;
  const slippage = useMemo(() => {
    try {
      return { basisPoints: parseSlippageBps(slippageInput), error: null };
    } catch (error) {
      return {
        basisPoints: null,
        error: error instanceof Error ? error.message : "Invalid slippage.",
      };
    }
  }, [slippageInput]);
  const { previewXmr, minimumXmr, amountQuoteError } = useMemo(() => {
    const empty = { previewXmr: null, minimumXmr: null, amountQuoteError: null };
    if (!parsedEth || !quote || slippage.basisPoints === null) return empty;
    try {
      return {
        previewXmr: calculatePreviewXmr(parsedEth, quote),
        minimumXmr: calculateMinimumXmr(parsedEth, quote, slippage.basisPoints),
        amountQuoteError: null,
      };
    } catch (error) {
      return { ...empty, amountQuoteError: error instanceof Error ? error.message : "Could not calculate XMR amounts." };
    }
  }, [parsedEth, quote, slippage.basisPoints]);
  const amountLimitError = parsedEth !== null && quote !== null
    ? validationError(() => requireIntentWithinLimit(parsedEth, quote))
    : null;
  const amountFeedback = [
    amountQuoteError,
    amountLimitError,
    ethError ?? (insufficientBalance ? INSUFFICIENT_BALANCE_MESSAGE : maximumError),
  ].filter(Boolean).join("\n");
  const formValid = Boolean(
    parsedEth &&
      previewXmr &&
      minimumXmr &&
      slippage.basisPoints !== null &&
      recipientAddress &&
      !addressResult.error &&
      !insufficientBalance &&
      !amountLimitError &&
      network &&
      quote,
  );

  async function openReview() {
    if (reviewing || submissionInFlight.current) return;
    setReviewError(null);
    if (reviewSnapshot) {
      setReviewOpen(true);
      return;
    }
    if (!account) {
      await connectWallet();
      return;
    }
    if (chainId !== 1) {
      await switchNetwork();
      return;
    }
    if (!formValid) {
      setReviewError("Enter an ETH amount and a valid Monero address, then wait for live network data.");
      return;
    }

    setReviewing(true);
    try {
      const [freshNetwork, freshQuote, freshBalance] = await Promise.all([refreshNetwork(), refreshQuote(), refreshBalance()]);
      const validatedAddress = validateMoneroAddress(recipientAddress);
      const ethPrincipal = parseEthAmount(ethAmount);
      const configuredSlippage = parseSlippageBps(slippageInput);
      // The refreshed estimate must still cover the deduction, even with tight slippage.
      requireIntentWithinLimit(ethPrincipal, freshQuote);
      calculatePreviewXmr(ethPrincipal, freshQuote);
      const minimumXmrAmount = calculateMinimumXmr(ethPrincipal, freshQuote, configuredSlippage);
      if (ethPrincipal > freshBalance) {
        throw new Error("The connected account does not have enough ETH for this escrow.");
      }
      setRecipientAddress(validatedAddress.address);
      setRisksApproved(false);
      setSubmitError(null);
      setReviewSnapshot({
        account,
        recipientAddress: validatedAddress.address,
        ethPrincipal,
        minimumXmrAmount,
        minimumPaymentHeight: freshNetwork.minimumPaymentHeight,
        randomxDifficulty: freshNetwork.networkDifficulty * BigInt(difficultyMultiplier),
        difficultyMultiplier,
        settlementWindowSeconds: settlementWindow,
        slippageBps: configuredSlippage,
        networkObservedAt: freshNetwork.observedAt,
        quote: freshQuote,
      });
      setReviewOpen(true);
    } catch (error) {
      setReviewError(error instanceof Error ? error.message : "Could not refresh live swap data.");
    } finally {
      setReviewing(false);
    }
  }

  async function useMaximumBalance() {
    if (!account || balance === null || maximumLoading) return;
    setMaximumLoading(true);
    setMaximumError(null);
    try {
      const [freshBalance, freshQuote] = await Promise.all([refreshBalance(), refreshQuote()]);
      const balanceMaximum = await estimateMaximumIntentValue(account, freshBalance);
      const quoteMaximum = calculateMaximumIntentEth(freshQuote);
      const maximum = balanceMaximum < quoteMaximum ? balanceMaximum : quoteMaximum;
      setEthAmount(formatEthAmount(maximum, 18));
    } catch (error) {
      setMaximumError(
        rpcRetryAt(error) > Date.now() ? readableWalletError(error) :
        error instanceof Error && (error.message.includes("balance is too low") || error.message.includes("refresh your ETH balance"))
          ? error.message
          : "Could not calculate the maximum swap amount. Refresh market data and try again.",
      );
    } finally {
      setMaximumLoading(false);
    }
  }

  function finishConfirmationWait() {
    clearTimeout(confirmationTimer.current);
    submissionInFlight.current = false;
    setSubmitting(false);
  }

  async function submitIntent() {
    if (!reviewSnapshot || reviewing || submissionInFlight.current) return;
    setSubmitError(null);
    submissionInFlight.current = true;
    setSubmitting(true);
    try {
      let tracker = pendingTransaction.current;
      // A confirmation retry only reads the submitted transaction, even if its
      // quote has expired or the wallet has since disconnected or changed.
      if (!tracker) {
        if (!risksApproved) {
          finishConfirmationWait();
          return;
        }
        if (
          !account ||
          !provider ||
          chainId !== 1 ||
          account.toLowerCase() !== reviewSnapshot.account.toLowerCase()
        ) {
          throw new Error("Reconnect the reviewed wallet on Ethereum mainnet, or close this review and start again.");
        }
        if (
          !moneroObservationIsFresh({
            minimumPaymentHeight: reviewSnapshot.minimumPaymentHeight,
            networkDifficulty: reviewSnapshot.randomxDifficulty / BigInt(reviewSnapshot.difficultyMultiplier),
            observedAt: reviewSnapshot.networkObservedAt,
            sources: [],
            unavailableSources: [],
          }) ||
          !quoteIsFresh(reviewSnapshot.quote)
        ) {
          setReviewOpen(false);
          setReviewSnapshot(null);
          setReviewError("The network data expired. Review again to approve current terms.");
          finishConfirmationWait();
          return;
        }

        const freshQuote = await refreshQuote();
        requireIntentWithinLimit(reviewSnapshot.ethPrincipal, freshQuote);

        const arguments_ = [
          stringToHex(reviewSnapshot.recipientAddress),
          reviewSnapshot.minimumXmrAmount,
          reviewSnapshot.minimumPaymentHeight,
          reviewSnapshot.randomxDifficulty,
          reviewSnapshot.settlementWindowSeconds,
        ] as const;
        const { request } = await publicClient.simulateContract({
          account,
          address: CONTRACT_ADDRESS,
          abi: CHAINJUMP_ABI,
          functionName: "createIntent",
          args: arguments_,
          value: reviewSnapshot.ethPrincipal,
        });
        const fromBlock = await publicClient.getBlockNumber({ cacheTime: 0 });
        const wallet = browserWalletClient(provider, account);
        const hash = await wallet.writeContract(request);
        tracker = onSubmitted({ hash, account, fromBlock, action: { kind: "intent", terms: reviewSnapshot } });
        if (!mounted.current) return;
        setTransactionHash(hash);
        pendingTransaction.current = tracker;
        const submittedTracker = tracker;
        // Attach completion exactly once. "Check again" never adds a second
        // success handler, starts another watcher, or requests a signature.
        void tracker.receipt.then(async (receipt) => {
          if (!mounted.current || pendingTransaction.current !== submittedTracker) return;
          pendingTransaction.current = null;
          finishConfirmationWait();
          setTransactionHash(null);
          setRisksApproved(false);
          try {
            requireIntentCreated(receipt, reviewSnapshot);
            setSubmitError(null);
            setReviewOpen(false);
            setReviewSnapshot(null);
            setEthAmount("");
            setRecipientAddress("");
          } catch (error) {
            setSubmitError(readableWalletError(error));
            setReviewError(readableWalletError(error));
          }
        });
      } else {
        tracker.check();
      }

      confirmationTimer.current = setTimeout(() => {
        finishConfirmationWait();
        setSubmitError(
          "Confirmation is taking longer than expected. Monitoring continues; Check again follows the same transaction without signing another one.",
        );
      }, CONFIRMATION_UI_TIMEOUT_MS);
    } catch (error) {
      setSubmitError(readableWalletError(error));
      setRisksApproved(false);
      finishConfirmationWait();
    }
  }

  const buttonLabel = transactionHash
    ? "View pending intent"
    : restoredIntentPending
      ? "Intent awaiting confirmation"
    : !account
      ? "Connect wallet"
      : chainId !== 1
        ? "Switch to Ethereum mainnet"
        : reviewing
          ? "Refreshing quote…"
          : "Review swap";

  const formBody = (
    <div className="intent-fields">
      <div className="card-heading">
        <div>
          <h1 id="intent-title">Swap</h1>
        </div>
        <button className="gear-button" type="button" onClick={() => setSettingsOpen(true)} aria-label="Swap settings">
          <GearIcon />
        </button>
      </div>

      <div className={`token-field ${ethError || insufficientBalance || maximumError || amountLimitError ? "field-error" : ""}`}>
        <span className="field-label-row">
          <label htmlFor="eth-amount">You pay</label>
          {balance === null ? (
            <small>Ethereum</small>
          ) : (
            <button
              className="balance-button"
              type="button"
              disabled={maximumLoading}
              onClick={() => void useMaximumBalance()}
              aria-label="Use maximum balance"
            >
              {maximumLoading ? "Calculating maximum…" : `Balance ${formatEthAmount(balance, 5)}`}
            </button>
          )}
        </span>
        <span className="token-value-row">
          <input
            id="eth-amount"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            value={ethAmount}
            onChange={(event) => {
              setEthAmount(event.target.value);
              setMaximumError(null);
            }}
            aria-label="ETH to swap"
            aria-invalid={Boolean(ethError || insufficientBalance || amountLimitError)}
            aria-describedby="eth-amount-feedback"
          />
          <strong><EthereumIcon className="token-symbol" /> ETH</strong>
        </span>
      </div>

      <div className="swap-direction" aria-hidden="true"><ArrowRightIcon /></div>

      <div className="token-field output-field">
        <span className="field-label-row">
          <span>You receive</span>
        </span>
        <span className="token-value-row">
          <output aria-label="XMR received preview">
            {previewXmr !== null ? formatXmrAmount(previewXmr) : quoteLoading ? "Loading…" : "0"}
          </output>
          <strong><MoneroIcon className="token-symbol" /> XMR</strong>
        </span>
        <small className="minimum-received">
          Min received <output aria-label="Minimum XMR received">{minimumXmr !== null ? formatXmrAmount(minimumXmr) : "0"}</output> XMR
        </small>
        <small className="minimum-received">Includes {formatXmrAmount(FIXED_XMR_DEDUCTION)} XMR fixed deduction</small>
      </div>

      {minimumXmr !== null && previewXmr !== null && minimumXmr > previewXmr ? (
        <p className="form-message warning" role="alert">{MINIMUM_ABOVE_PREVIEW_WARNING}</p>
      ) : null}

      <div className={quoteError ? "quote-line error" : "quote-line"}>
        <span className={quote && !quoteError ? "status-dot connected" : "status-dot"} />
        <span>
          {quote
            ? `Kraken market · 1 ETH = ${formatKrakenRate(quote)} XMR`
            : quoteLoading
              ? "Loading Kraken market…"
              : "Kraken market unavailable"}
        </span>
        <button type="button" onClick={() => void refreshQuote()} disabled={quoteLoading} aria-label="Refresh Kraken quote">
          <RefreshIcon className={quoteLoading ? "spinning" : ""} />
        </button>
      </div>

      <label className={`address-input ${addressResult.error ? "field-error" : ""}`}>
        <span>Monero recipient</span>
        <textarea
          rows={2}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder="Paste a mainnet address or subaddress"
          value={recipientAddress}
          onChange={(event) => setRecipientAddress(event.target.value)}
        />
        {addressResult.kind ? (
          <small>Valid {addressResult.kind === "subaddress" ? "subaddress" : "standard address"}</small>
        ) : null}
      </label>
      {addressResult.error ? <p className="inline-error">{addressResult.error}</p> : null}

      {reviewError || systemError ? <p className="form-message error" role="alert">{reviewError ?? systemError}</p> : null}

      <button
        className="primary-button intent-submit"
        type="button"
        disabled={(!transactionHash && (restoredIntentPending || (Boolean(account) && chainId === 1 && !formValid))) || reviewing || submitting}
        onClick={() => void openReview()}
      >
        {buttonLabel}
        {reviewing ? <span className="button-spinner" /> : <ArrowRightIcon />}
      </button>

      {settingsOpen ? (
        <SettingsDialog
          slippageInput={slippageInput}
          settlementWindow={settlementWindow}
          difficultyMultiplier={difficultyMultiplier}
          network={network}
          networkLoading={networkLoading}
          networkError={networkError}
          onSlippage={setSlippageInput}
          onSettlementWindow={setSettlementWindow}
          onDifficultyMultiplier={setDifficultyMultiplier}
          onRefreshNetwork={() => void refreshNetwork()}
          onClose={() => setSettingsOpen(false)}
        />
      ) : null}

      {reviewOpen && reviewSnapshot ? (
        <ReviewDialog
          snapshot={reviewSnapshot}
          account={reviewSnapshot.account}
          submitting={submitting}
          transactionHash={transactionHash}
          submitError={submitError}
          risksApproved={risksApproved}
          onRisksApproved={setRisksApproved}
          onClose={() => {
            if (submissionInFlight.current) return;
            setReviewOpen(false);
            if (!transactionHash) setReviewSnapshot(null);
          }}
          onSubmit={() => void submitIntent()}
        />
      ) : null}
    </div>
  );

  return (
    <div className="intent-layout" data-sizing-text={`${INTENT_LIMIT_MESSAGE}\n${INSUFFICIENT_BALANCE_MESSAGE}`}>
      <section className="intent-card" aria-labelledby="intent-title">
        {formBody}
        <div id="eth-amount-feedback" className="inline-error amount-feedback" aria-live="polite" aria-atomic="true">
          {amountFeedback}
        </div>
      </section>
    </div>
  );
}

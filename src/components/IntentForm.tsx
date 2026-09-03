import { useMemo, useState } from "react";
import {
  decodeEventLog,
  stringToHex,
  type Address,
  type Hash,
  type Hex,
} from "viem";

import { formatEthAmount, formatInteger, formatXmrAmount, parseEthAmount } from "../lib/amounts";
import { CHAINJUMP_ABI, CONTRACT_ADDRESS, EXPECTED_DEPLOYMENT } from "../lib/contract";
import { browserWalletClient, publicClient, readableWalletError } from "../lib/ethereum";
import { validateMoneroAddress, type MoneroAddressKind } from "../lib/monero";
import {
  moneroObservationIsFresh,
  MONERO_NODES,
  type MoneroNetworkObservation,
} from "../lib/monero-network";
import {
  calculateMinimumXmr,
  calculatePreviewXmr,
  formatKucoinRate,
  parseSlippageBps,
  quoteIsFresh,
  type KucoinQuote,
} from "../lib/quote";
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

interface ReviewSnapshot {
  recipientAddress: string;
  addressKind: MoneroAddressKind;
  ethPrincipal: bigint;
  minimumXmrAmount: bigint;
  minimumPaymentHeight: bigint;
  randomxDifficulty: bigint;
  difficultyMultiplier: number;
  settlementWindowSeconds: number;
  slippageBps: number;
  networkObservedAt: number;
  networkSourceCount: number;
  quote: KucoinQuote;
}

interface IntentFormProps {
  account: Address | null;
  chainId: number | null;
  provider?: EthereumProvider;
  balance: bigint | null;
  contractReady: boolean;
  systemError: string | null;
  network: MoneroNetworkObservation | null;
  networkLoading: boolean;
  networkError: string | null;
  quote: KucoinQuote | null;
  quoteLoading: boolean;
  quoteError: string | null;
  refreshNetwork: () => Promise<MoneroNetworkObservation>;
  refreshQuote: () => Promise<KucoinQuote>;
  connectWallet: () => Promise<Address | null>;
  switchNetwork: () => Promise<boolean>;
  onCreated: (hash: Hash, swapId: Hex | null) => Promise<void> | void;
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
  slippageBps,
  slippageError,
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
  slippageBps: number | null;
  slippageError: string | null;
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
  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={onClose}>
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
          <button className="dialog-close" type="button" onClick={onClose} aria-label="Close settings">×</button>
        </div>

        <fieldset className="settings-group">
          <legend>Maximum slippage</legend>
          <div className="segmented-options slippage-options">
            {SLIPPAGE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={slippageBps === option.basisPoints}
                className={slippageBps === option.basisPoints ? "active" : ""}
                onClick={() => onSlippage(option.value)}
              >
                {option.value}%
              </button>
            ))}
          </div>
          <label className={slippageError ? "slippage-input error" : "slippage-input"}>
            <span className="slippage-caption">Custom</span>
            <input
              inputMode="decimal"
              autoComplete="off"
              value={slippageInput}
              onChange={(event) => onSlippage(event.target.value)}
              aria-label="Custom slippage"
              aria-invalid={Boolean(slippageError)}
            />
            <span className="slippage-unit">%</span>
          </label>
          <p>{slippageError ?? "Applied to the fair-market rate to calculate the onchain minimum."}</p>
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

        <button className="primary-button" type="button" onClick={onClose}>Done</button>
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
  heightApproved,
  risksApproved,
  onHeightApproved,
  onRisksApproved,
  onClose,
  onSubmit,
}: {
  snapshot: ReviewSnapshot;
  account: Address;
  submitting: boolean;
  transactionHash: Hash | null;
  submitError: string | null;
  heightApproved: boolean;
  risksApproved: boolean;
  onHeightApproved: (checked: boolean) => void;
  onRisksApproved: (checked: boolean) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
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
            <span className="eyebrow">Final review</span>
            <h2 id="review-title">Create this intent?</h2>
          </div>
          <button className="dialog-close" type="button" onClick={onClose} disabled={submitting} aria-label="Close review">×</button>
        </div>

        <div className="review-route" aria-label="Swap summary">
          <div><span>You escrow</span><strong>{formatEthAmount(snapshot.ethPrincipal, 18)} ETH</strong></div>
          <ArrowRightIcon />
          <div><span>You receive at least</span><strong>{formatXmrAmount(snapshot.minimumXmrAmount)} XMR</strong></div>
        </div>

        <div className="review-quote">
          <span>KuCoin fair market</span>
          <strong>1 ETH = {formatKucoinRate(snapshot.quote)} XMR</strong>
          <span>{formatSlippage(snapshot.slippageBps)} slippage applied</span>
        </div>

        <dl className="review-details">
          <div><dt>Recipient</dt><dd title={snapshot.recipientAddress}>{snapshot.recipientAddress.slice(0, 12)}…{snapshot.recipientAddress.slice(-12)}</dd></div>
          <div><dt>Terms</dt><dd>{snapshot.settlementWindowSeconds / 3_600}h · {snapshot.difficultyMultiplier}× RandomX</dd></div>
          <div><dt>Wallet</dt><dd>{account.slice(0, 8)}…{account.slice(-6)}</dd></div>
          <div><dt>Address</dt><dd>{snapshot.addressKind === "subaddress" ? "Mainnet subaddress" : "Mainnet standard"}</dd></div>
        </dl>

        <label className="approval-row">
          <input type="checkbox" checked={heightApproved} onChange={(event) => onHeightApproved(event.target.checked)} disabled={submitting} />
          <span className="custom-check"><CheckIcon /></span>
          <span>I approve Monero payment height <strong>#{formatInteger(snapshot.minimumPaymentHeight)}</strong>, checked with {snapshot.networkSourceCount} independent nodes.</span>
        </label>
        <label className="approval-row">
          <input type="checkbox" checked={risksApproved} onChange={(event) => onRisksApproved(event.target.checked)} disabled={submitting} />
          <span className="custom-check"><CheckIcon /></span>
          <span>I understand the recipient address is public on Ethereum and Chainjump is experimental.</span>
        </label>

        {submitError ? <p className="form-message error" role="alert">{submitError}</p> : null}
        {transactionHash ? (
          <p className="form-message pending" role="status">
            Transaction submitted. Waiting for confirmation…
            <a href={`https://etherscan.io/tx/${transactionHash}`} target="_blank" rel="noreferrer">View transaction</a>
          </p>
        ) : null}

        <button className="primary-button review-submit" type="button" disabled={!heightApproved || !risksApproved || submitting} onClick={onSubmit}>
          {submitting ? (transactionHash ? "Confirming on Ethereum…" : "Confirm in wallet…") : `Create intent · ${formatEthAmount(snapshot.ethPrincipal, 18)} ETH`}
          {!submitting ? <ArrowRightIcon /> : <span className="button-spinner" />}
        </button>
        <p className="gas-note">Ethereum gas is added by your wallet. Chainjump charges no frontend fee.</p>
      </section>
    </div>
  );
}

export function IntentForm({
  account,
  chainId,
  provider,
  balance,
  contractReady,
  systemError,
  network,
  networkLoading,
  networkError,
  quote,
  quoteLoading,
  quoteError,
  refreshNetwork,
  refreshQuote,
  connectWallet,
  switchNetwork,
  onCreated,
}: IntentFormProps) {
  const [ethAmount, setEthAmount] = useState("");
  const [recipientAddress, setRecipientAddress] = useState("");
  const [slippageInput, setSlippageInput] = useState("1.5");
  const [settlementWindow, setSettlementWindow] = useState(86_400);
  const [difficultyMultiplier, setDifficultyMultiplier] = useState(1);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewSnapshot, setReviewSnapshot] = useState<ReviewSnapshot | null>(null);
  const [heightApproved, setHeightApproved] = useState(false);
  const [risksApproved, setRisksApproved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [transactionHash, setTransactionHash] = useState<Hash | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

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
  const previewXmr = useMemo(() => {
    if (!parsedEth || !quote) return null;
    try {
      return calculatePreviewXmr(parsedEth, quote);
    } catch {
      return null;
    }
  }, [parsedEth, quote]);
  const minimumXmr = useMemo(() => {
    if (!parsedEth || !quote || slippage.basisPoints === null) return null;
    try {
      return calculateMinimumXmr(parsedEth, quote, slippage.basisPoints);
    } catch {
      return null;
    }
  }, [parsedEth, quote, slippage.basisPoints]);
  const formValid = Boolean(
    parsedEth &&
      previewXmr &&
      minimumXmr &&
      slippage.basisPoints !== null &&
      recipientAddress &&
      !addressResult.error &&
      !insufficientBalance &&
      network &&
      contractReady &&
      quote,
  );

  async function openReview() {
    setReviewError(null);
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
      const [freshNetwork, freshQuote] = await Promise.all([refreshNetwork(), refreshQuote()]);
      const validatedAddress = validateMoneroAddress(recipientAddress);
      const ethPrincipal = parseEthAmount(ethAmount);
      const configuredSlippage = parseSlippageBps(slippageInput);
      const minimumXmrAmount = calculateMinimumXmr(ethPrincipal, freshQuote, configuredSlippage);
      if (balance !== null && ethPrincipal > balance) {
        throw new Error("The connected account does not have enough ETH for this escrow.");
      }
      setRecipientAddress(validatedAddress.address);
      setHeightApproved(false);
      setRisksApproved(false);
      setSubmitError(null);
      setTransactionHash(null);
      setReviewSnapshot({
        recipientAddress: validatedAddress.address,
        addressKind: validatedAddress.kind,
        ethPrincipal,
        minimumXmrAmount,
        minimumPaymentHeight: freshNetwork.minimumPaymentHeight,
        randomxDifficulty: freshNetwork.networkDifficulty * BigInt(difficultyMultiplier),
        difficultyMultiplier,
        settlementWindowSeconds: settlementWindow,
        slippageBps: configuredSlippage,
        networkObservedAt: freshNetwork.observedAt,
        networkSourceCount: freshNetwork.sources.length,
        quote: freshQuote,
      });
    } catch (error) {
      setReviewError(error instanceof Error ? error.message : "Could not refresh live swap data.");
    } finally {
      setReviewing(false);
    }
  }

  async function submitIntent() {
    if (!reviewSnapshot || !account || !provider) return;
    setSubmitError(null);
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
      setReviewSnapshot(null);
      setReviewError("The network data expired. Review again to approve current terms.");
      return;
    }

    setSubmitting(true);
    try {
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
      const wallet = browserWalletClient(provider, account);
      const hash = await wallet.writeContract(request);
      setTransactionHash(hash);
      const receipt = await publicClient.waitForTransactionReceipt({ hash, confirmations: 1, timeout: 180_000 });
      if (receipt.status !== "success") throw new Error("The intent transaction reverted.");

      let swapId: Hex | null = null;
      for (const log of receipt.logs) {
        if (log.address.toLowerCase() !== CONTRACT_ADDRESS.toLowerCase()) continue;
        try {
          const decoded = decodeEventLog({ abi: CHAINJUMP_ABI, data: log.data, topics: log.topics });
          if (decoded.eventName === "IntentCreated") {
            swapId = decoded.args.swapId;
            break;
          }
        } catch {
          // Ignore unrelated logs in the same receipt.
        }
      }

      setReviewSnapshot(null);
      setEthAmount("");
      setRecipientAddress("");
      setHeightApproved(false);
      setRisksApproved(false);
      setTransactionHash(null);
      await onCreated(hash, swapId);
    } catch (error) {
      setSubmitError(readableWalletError(error));
    } finally {
      setSubmitting(false);
    }
  }

  const buttonLabel = !account
    ? "Connect wallet"
    : chainId !== 1
      ? "Switch to Ethereum mainnet"
      : reviewing
        ? "Refreshing quote…"
        : "Review swap";

  return (
    <section className="intent-card" aria-labelledby="intent-title">
      <div className="card-heading">
        <div>
          <span className="eyebrow">ETH → XMR</span>
          <h1 id="intent-title">Swap privately</h1>
        </div>
        <button className="gear-button" type="button" onClick={() => setSettingsOpen(true)} aria-label="Swap settings">
          <GearIcon />
        </button>
      </div>

      <label className={`token-field ${ethError || insufficientBalance ? "field-error" : ""}`}>
        <span className="field-label-row">
          <span>You pay</span>
          <small>{balance === null ? "Ethereum" : `Balance ${formatEthAmount(balance, 5)}`}</small>
        </span>
        <span className="token-value-row">
          <input
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            value={ethAmount}
            onChange={(event) => setEthAmount(event.target.value)}
            aria-label="ETH to swap"
          />
          <strong><EthereumIcon className="token-symbol" /> ETH</strong>
        </span>
      </label>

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
      </div>

      <div className={quoteError ? "quote-line error" : "quote-line"}>
        <span className={quote && !quoteError ? "status-dot connected" : "status-dot"} />
        <span>
          {quote
            ? `KuCoin market · 1 ETH = ${formatKucoinRate(quote)} XMR`
            : quoteLoading
              ? "Loading KuCoin market…"
              : "KuCoin market unavailable"}
        </span>
        <button type="button" onClick={() => void refreshQuote()} disabled={quoteLoading} aria-label="Refresh KuCoin quote">
          <RefreshIcon className={quoteLoading ? "spinning" : ""} />
        </button>
      </div>

      {(ethError || insufficientBalance) ? (
        <p className="inline-error">{ethError ?? "Amount exceeds the connected ETH balance."}</p>
      ) : null}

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
        disabled={(Boolean(account) && chainId === 1 && !formValid) || reviewing}
        onClick={() => void openReview()}
      >
        {buttonLabel}
        {reviewing ? <span className="button-spinner" /> : <ArrowRightIcon />}
      </button>

      {settingsOpen ? (
        <SettingsDialog
          slippageInput={slippageInput}
          slippageBps={slippage.basisPoints}
          slippageError={slippage.error}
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

      {reviewSnapshot && account ? (
        <ReviewDialog
          snapshot={reviewSnapshot}
          account={account}
          submitting={submitting}
          transactionHash={transactionHash}
          submitError={submitError}
          heightApproved={heightApproved}
          risksApproved={risksApproved}
          onHeightApproved={setHeightApproved}
          onRisksApproved={setRisksApproved}
          onClose={() => {
            if (!submitting) setReviewSnapshot(null);
          }}
          onSubmit={() => void submitIntent()}
        />
      ) : null}
    </section>
  );
}

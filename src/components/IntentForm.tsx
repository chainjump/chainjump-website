import { useMemo, useState } from "react";
import {
  decodeEventLog,
  stringToHex,
  type Address,
  type Hash,
  type Hex,
} from "viem";

import { parseEthAmount, parseXmrAmount, formatEthAmount, formatInteger, formatXmrAmount } from "../lib/amounts";
import { CHAINJUMP_ABI, CONTRACT_ADDRESS, EXPECTED_DEPLOYMENT } from "../lib/contract";
import { browserWalletClient, publicClient, readableWalletError } from "../lib/ethereum";
import { validateMoneroAddress, type MoneroAddressKind } from "../lib/monero";
import {
  moneroObservationIsFresh,
  MONERO_NODES,
  type MoneroNetworkObservation,
} from "../lib/monero-network";
import { ArrowRightIcon, CheckIcon, RefreshIcon, ShieldIcon } from "./Icons";

const WINDOW_OPTIONS = [
  { value: 7_200, label: "2 hours", note: "Recommended" },
  { value: 21_600, label: "6 hours", note: "More time" },
  { value: 43_200, label: "12 hours", note: "Extended" },
  { value: 86_400, label: "24 hours", note: "Maximum" },
] as const;

interface ReviewSnapshot {
  recipientAddress: string;
  addressKind: MoneroAddressKind;
  ethPrincipal: bigint;
  minimumXmrAmount: bigint;
  minimumPaymentHeight: bigint;
  randomxDifficulty: bigint;
  difficultyMultiplier: number;
  settlementWindowSeconds: number;
  networkObservedAt: number;
  networkSourceCount: number;
}

interface IntentFormProps {
  account: Address | null;
  chainId: number | null;
  provider?: EthereumProvider;
  balance: bigint | null;
  contractReady: boolean;
  network: MoneroNetworkObservation | null;
  networkLoading: boolean;
  networkError: string | null;
  refreshNetwork: () => Promise<MoneroNetworkObservation>;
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
          <button className="dialog-close" type="button" onClick={onClose} disabled={submitting} aria-label="Close review">
            ×
          </button>
        </div>

        <div className="review-route" aria-label="Swap summary">
          <div>
            <span>You escrow</span>
            <strong>{formatEthAmount(snapshot.ethPrincipal, 18)} ETH</strong>
          </div>
          <ArrowRightIcon />
          <div>
            <span>You receive at least</span>
            <strong>{formatXmrAmount(snapshot.minimumXmrAmount)} XMR</strong>
          </div>
        </div>

        <dl className="review-details">
          <div>
            <dt>Payment address</dt>
            <dd title={snapshot.recipientAddress}>{snapshot.recipientAddress.slice(0, 12)}…{snapshot.recipientAddress.slice(-12)}</dd>
          </div>
          <div>
            <dt>Address type</dt>
            <dd>{snapshot.addressKind === "subaddress" ? "Mainnet subaddress" : "Mainnet standard"}</dd>
          </div>
          <div>
            <dt>Settlement window</dt>
            <dd>{snapshot.settlementWindowSeconds / 3_600} hours after auction</dd>
          </div>
          <div>
            <dt>RandomX threshold</dt>
            <dd>{formatInteger(snapshot.randomxDifficulty)} ({snapshot.difficultyMultiplier}× network)</dd>
          </div>
          <div>
            <dt>Contract</dt>
            <dd>0xf499…a56e · Ethereum mainnet</dd>
          </div>
          <div>
            <dt>Connected account</dt>
            <dd>{account.slice(0, 8)}…{account.slice(-6)}</dd>
          </div>
        </dl>

        <label className="approval-row">
          <input
            type="checkbox"
            checked={heightApproved}
            onChange={(event) => onHeightApproved(event.target.checked)}
            disabled={submitting}
          />
          <span className="custom-check"><CheckIcon /></span>
          <span>
            I approve minimum payment height <strong>#{formatInteger(snapshot.minimumPaymentHeight)}</strong>, observed from {snapshot.networkSourceCount} independent Monero nodes.
          </span>
        </label>
        <label className="approval-row">
          <input
            type="checkbox"
            checked={risksApproved}
            onChange={(event) => onRisksApproved(event.target.checked)}
            disabled={submitting}
          />
          <span className="custom-check"><CheckIcon /></span>
          <span>
            I understand the address and terms become public, the escrow is irrevocable, and this experimental protocol is not a Monero light client.
          </span>
        </label>

        {submitError ? <p className="form-message error" role="alert">{submitError}</p> : null}
        {transactionHash ? (
          <p className="form-message pending" role="status">
            Transaction submitted. Waiting for Ethereum confirmation…
            <a href={`https://etherscan.io/tx/${transactionHash}`} target="_blank" rel="noreferrer">View transaction</a>
          </p>
        ) : null}

        <button
          className="primary-button review-submit"
          type="button"
          disabled={!heightApproved || !risksApproved || submitting}
          onClick={onSubmit}
        >
          {submitting ? (transactionHash ? "Confirming on Ethereum…" : "Confirm in MetaMask…") : `Create intent · ${formatEthAmount(snapshot.ethPrincipal, 18)} ETH`}
          {!submitting ? <ArrowRightIcon /> : <span className="button-spinner" />}
        </button>
        <p className="gas-note">Network gas is added by MetaMask. Chainjump charges no frontend fee.</p>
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
  network,
  networkLoading,
  networkError,
  refreshNetwork,
  connectWallet,
  switchNetwork,
  onCreated,
}: IntentFormProps) {
  const [ethAmount, setEthAmount] = useState("");
  const [xmrAmount, setXmrAmount] = useState("");
  const [recipientAddress, setRecipientAddress] = useState("");
  const [settlementWindow, setSettlementWindow] = useState(7_200);
  const [difficultyMultiplier, setDifficultyMultiplier] = useState(1);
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
  const xmrError = useMemo(
    () => (xmrAmount ? validationError(() => parseXmrAmount(xmrAmount)) : null),
    [xmrAmount],
  );
  const addressResult = useMemo(() => {
    if (!recipientAddress) return { error: null, kind: null as MoneroAddressKind | null };
    try {
      return { error: null, kind: validateMoneroAddress(recipientAddress).kind };
    } catch (error) {
      return {
        error: error instanceof Error ? error.message : "Invalid Monero address.",
        kind: null,
      };
    }
  }, [recipientAddress]);

  const parsedEth = !ethError && ethAmount ? parseEthAmount(ethAmount) : null;
  const insufficientBalance = parsedEth !== null && balance !== null && parsedEth > balance;
  const formValid = Boolean(
    ethAmount &&
      xmrAmount &&
      recipientAddress &&
      !ethError &&
      !xmrError &&
      !addressResult.error &&
      !insufficientBalance &&
      network &&
      contractReady,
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
      setReviewError("Complete every intent term before reviewing the transaction.");
      return;
    }

    setReviewing(true);
    try {
      const freshNetwork = await refreshNetwork();
      const validatedAddress = validateMoneroAddress(recipientAddress);
      const ethPrincipal = parseEthAmount(ethAmount);
      const minimumXmrAmount = parseXmrAmount(xmrAmount);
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
        networkObservedAt: freshNetwork.observedAt,
        networkSourceCount: freshNetwork.sources.length,
      });
      setReviewing(false);
    } catch (error) {
      setReviewing(false);
      setReviewError(error instanceof Error ? error.message : "Could not refresh Monero network state.");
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
      })
    ) {
      setReviewSnapshot(null);
      setReviewing(false);
      setReviewError("The Monero observation expired. Review again to approve a current height.");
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
      const receipt = await publicClient.waitForTransactionReceipt({
        hash,
        confirmations: 1,
        timeout: 180_000,
      });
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
      setReviewing(false);
      setEthAmount("");
      setXmrAmount("");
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
    ? "Connect MetaMask"
    : chainId !== 1
      ? "Switch to Ethereum mainnet"
      : reviewing
        ? "Refreshing Monero state…"
        : "Review intent";

  return (
    <section className="intent-card" id="swap" aria-labelledby="intent-title">
      <div className="card-heading">
        <div>
          <span className="eyebrow">New swap</span>
          <h2 id="intent-title">Create an intent</h2>
        </div>
        <span className="step-count">01 / 02</span>
      </div>

      <div className="field-grid amounts-grid">
        <label className={`field ${ethError || insufficientBalance ? "field-error" : ""}`}>
          <span className="field-label">You escrow</span>
          <span className="amount-input-row">
            <input
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={ethAmount}
              onChange={(event) => setEthAmount(event.target.value)}
              aria-label="ETH to escrow"
            />
            <strong>ETH</strong>
          </span>
          <small>{balance === null ? "Native Ethereum" : `Balance ${formatEthAmount(balance, 5)} ETH`}</small>
        </label>
        <label className={`field ${xmrError ? "field-error" : ""}`}>
          <span className="field-label">Minimum you receive</span>
          <span className="amount-input-row">
            <input
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={xmrAmount}
              onChange={(event) => setXmrAmount(event.target.value)}
              aria-label="Minimum XMR to receive"
            />
            <strong>XMR</strong>
          </span>
          <small>Solvers can bid a higher amount</small>
        </label>
      </div>
      {ethError || xmrError || insufficientBalance ? (
        <p className="inline-error">{ethError ?? xmrError ?? "Amount exceeds the connected ETH balance."}</p>
      ) : null}

      <label className={`field address-field ${addressResult.error ? "field-error" : ""}`}>
        <span className="field-label-row">
          <span className="field-label">Monero recipient</span>
          <span className={recipientAddress.trim().length === 95 ? "valid-count" : ""}>{recipientAddress.trim().length} / 95</span>
        </span>
        <textarea
          rows={2}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder="Paste a mainnet standard address or subaddress"
          value={recipientAddress}
          onChange={(event) => setRecipientAddress(event.target.value)}
        />
        <small>
          {addressResult.kind
            ? `Valid ${addressResult.kind === "subaddress" ? "subaddress" : "standard address"} · guest-compatible keys`
            : "A fresh subaddress is recommended"}
        </small>
      </label>
      {addressResult.error ? <p className="inline-error">{addressResult.error}</p> : null}
      <div className="privacy-callout">
        <ShieldIcon />
        <p><strong>Public before private.</strong> Your Monero address is permanently visible in the Ethereum creation transaction. Use a fresh subaddress to avoid linking activity.</p>
      </div>

      <fieldset className="choice-fieldset">
        <legend>Settlement window</legend>
        <div className="choice-grid window-grid">
          {WINDOW_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={settlementWindow === option.value ? "choice active" : "choice"}
              onClick={() => setSettlementWindow(option.value)}
            >
              <strong>{option.label}</strong>
              <span>{option.note}</span>
            </button>
          ))}
        </div>
        <p className="field-help">The 61-second auction runs first. Current solvers require at least 2 hours to pay XMR and produce the proof.</p>
      </fieldset>

      <fieldset className="choice-fieldset difficulty-fieldset">
        <legend>RandomX threshold</legend>
        <div className="difficulty-row">
          <div className="choice-grid difficulty-grid">
            {[1, 2, EXPECTED_DEPLOYMENT.maximumDifficultyMultiplier].map((multiplier) => (
              <button
                key={multiplier}
                type="button"
                className={difficultyMultiplier === multiplier ? "choice active" : "choice"}
                onClick={() => setDifficultyMultiplier(multiplier)}
              >
                <strong>{multiplier}×</strong>
                <span>{multiplier === 1 ? "Network" : multiplier === 2 ? "Stronger" : "Maximum"}</span>
              </button>
            ))}
          </div>
          <div className={`network-readout ${networkError ? "network-error" : ""}`}>
            <div>
              <span className={`network-light ${network && !networkError ? "online" : ""}`} />
              <strong>{networkLoading ? "Checking Monero…" : networkError ? "Network check failed" : "Monero observed"}</strong>
            </div>
            {network ? (
              <p>Next height <b>#{formatInteger(network.minimumPaymentHeight)}</b> · {network.sources.length}/{MONERO_NODES.length} nodes</p>
            ) : (
              <p>{networkError ?? "Contacting independent nodes"}</p>
            )}
            <button type="button" onClick={() => void refreshNetwork()} disabled={networkLoading} aria-label="Refresh Monero network state">
              <RefreshIcon /> Refresh
            </button>
          </div>
        </div>
        <p className="field-help">The exact integer ({network ? formatInteger(network.networkDifficulty * BigInt(difficultyMultiplier)) : "waiting for network"}) is fixed in your intent.</p>
      </fieldset>

      {reviewError ? <p className="form-message error" role="alert">{reviewError}</p> : null}
      <button
        className="primary-button intent-submit"
        type="button"
        disabled={(Boolean(account) && chainId === 1 && !formValid) || reviewing}
        onClick={() => void openReview()}
      >
        {buttonLabel}
        {reviewing ? <span className="button-spinner" /> : <ArrowRightIcon />}
      </button>
      <div className="contract-note">
        <span>Immutable mainnet contract</span>
        <a href="https://etherscan.io/address/0xf4990379eb483325373b8fa21c9c82f3aaafa56e" target="_blank" rel="noreferrer">0xf499…a56e</a>
      </div>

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

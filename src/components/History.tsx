import { useMemo, useRef, useState } from "react";
import type { Address, Hex } from "viem";

import { formatEthAmount, formatInteger, formatXmrAmount } from "../lib/amounts";
import {
  currentWinningBid,
  deriveSwapStatus,
  transactionUrl,
  type HistoryEvent,
  type SwapHistory,
  type SwapStatus,
} from "../lib/history";
import { ArrowUpRightIcon, ClockIcon, CopyIcon, RefreshIcon } from "./Icons";

interface HistoryProps {
  account: Address | null;
  swaps: SwapHistory[];
  loading: boolean;
  error: string | null;
  nowSeconds: number;
  chainTimestamp: number;
  expiringSwapId: Hex | null;
  pendingRefundIds?: Hex[];
  indexedBlock?: bigint;
  indexStale?: boolean;
  onConnect: () => void;
  onRefresh: () => Promise<void>;
  onExpire: (swap: SwapHistory) => void;
  onCreate: () => void;
}

const MINIMUM_REFRESH_FEEDBACK_MS = 400;

const STATUS_LABELS: Record<SwapStatus, string> = {
  auction: "Auction open",
  settlement: "Solver settling",
  refundable: "Refund available",
  settled: "Completed",
  refunded: "Refunded",
};

function formatTimestamp(timestamp: number | undefined): string {
  if (!timestamp) return "Pending timestamp";
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(timestamp * 1_000));
}

function formatRemaining(target: number, now: number): string {
  const difference = Math.max(0, target - now);
  if (difference < 60) return `${difference}s`;
  const minutes = Math.ceil(difference / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder ? `${hours}h ${remainder}m` : `${hours}h`;
}

function eventTitle(event: HistoryEvent): string {
  switch (event.kind) {
    case "created":
      return "Intent funded";
    case "bid":
      return event.xmrAmount ? `Bid raised to ${formatXmrAmount(event.xmrAmount)} XMR` : "Bid placed";
    case "settled":
      return "Payment proof settled";
    case "expired":
      return "Escrow refunded";
  }
}

function shorten(value: string, start = 10, end = 8): string {
  return `${value.slice(0, start)}…${value.slice(-end)}`;
}

function Timeline({ events }: { events: HistoryEvent[] }) {
  return (
    <ol className="event-timeline">
      {events.map((event) => (
        <li key={`${event.transactionHash}-${event.logIndex}`}>
          <span className={`event-marker ${event.kind}`} />
          <div>
            <strong>{eventTitle(event)}</strong>
            <span>{formatTimestamp(event.timestamp)} · block {formatInteger(event.blockNumber)}</span>
            {event.solver ? <span>Solver {shorten(event.solver, 8, 6)}</span> : null}
            {event.paymentTxid ? <span>Monero tx {shorten(event.paymentTxid, 10, 8)}</span> : null}
          </div>
          <a href={transactionUrl(event.transactionHash)} target="_blank" rel="noreferrer" aria-label={`View ${eventTitle(event)} on Etherscan`}>
            <ArrowUpRightIcon />
          </a>
        </li>
      ))}
    </ol>
  );
}

function SwapCard({
  swap,
  nowSeconds,
  chainTimestamp,
  expiring,
  stale,
  onExpire,
}: {
  swap: SwapHistory;
  nowSeconds: number;
  chainTimestamp: number;
  expiring: boolean;
  stale: boolean;
  onExpire: () => void;
}) {
  const status = deriveSwapStatus(swap, chainTimestamp);
  const winningBid = currentWinningBid(swap);
  const displayXmr = winningBid?.xmrAmount ?? swap.minimumXmrAmount;
  const [copied, setCopied] = useState(false);

  const awaitingUpdate =
    (status === "auction" && nowSeconds >= swap.auctionEndTimestamp) ||
    (status === "settlement" && nowSeconds >= swap.deadlineTimestamp);
  const timer = awaitingUpdate
    ? "Waiting for an Ethereum update"
    : status === "auction"
      ? `Auction closes in ${formatRemaining(swap.auctionEndTimestamp, nowSeconds)}`
      : status === "settlement"
        ? `Deadline in ${formatRemaining(swap.deadlineTimestamp, nowSeconds)}`
        : null;

  async function copySwapId() {
    await navigator.clipboard.writeText(swap.swapId);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1_500);
  }

  return (
    <article className="swap-card">
      <header className="swap-card-header">
        <div>
          <span className={`status-badge ${status}`}><span />{awaitingUpdate ? "Updating status…" : STATUS_LABELS[status]}</span>
          {timer ? <span className="status-timer"><ClockIcon />{timer}</span> : null}
        </div>
        <button className="copy-id" type="button" onClick={() => void copySwapId()} title="Copy swap ID">
          <CopyIcon /> {copied ? "Copied" : shorten(swap.swapId, 8, 6)}
        </button>
      </header>

      <div className="swap-route">
        <div>
          <span>Escrowed</span>
          <strong>{formatEthAmount(swap.ethPrincipal, 18)} <b>ETH</b></strong>
        </div>
        <div className="route-line" aria-hidden="true"><span /><i /><span /></div>
        <div>
          <span>{winningBid ? "Best quote" : "Minimum received"}</span>
          <strong>{formatXmrAmount(displayXmr)} <b>XMR</b></strong>
        </div>
      </div>

      <div className="swap-meta">
        <div><span>Created</span><strong>{formatTimestamp(swap.auctionEndTimestamp - 61)}</strong></div>
        <div><span>Payment height</span><strong>#{formatInteger(swap.minimumPaymentHeight)}</strong></div>
        <div><span>Recipient</span><strong title={swap.recipientAddress}>{shorten(swap.recipientAddress, 9, 7)}</strong></div>
      </div>

      {status === "refundable" ? (
        <div className="refund-callout">
          <p><strong>Your intent was not filled.</strong> You can reclaim the ETH{winningBid ? " and solver bond" : ""}.</p>
          <button type="button" onClick={onExpire} disabled={expiring || stale}>
            {expiring ? "Confirming…" : stale ? "Waiting for index update…" : "Claim refund"}
            {expiring ? <span className="button-spinner dark" /> : null}
          </button>
        </div>
      ) : null}

      <details className="swap-details">
        <summary>Transaction history <span>{swap.events.length} event{swap.events.length === 1 ? "" : "s"}</span></summary>
        <Timeline events={swap.events} />
        <dl>
          <div><dt>RandomX threshold</dt><dd>{formatInteger(swap.randomxDifficulty)}</dd></div>
          <div><dt>Settlement deadline</dt><dd>{formatTimestamp(swap.deadlineTimestamp)}</dd></div>
        </dl>
      </details>
    </article>
  );
}

export function History({
  account,
  swaps,
  loading,
  error,
  nowSeconds,
  chainTimestamp,
  expiringSwapId,
  pendingRefundIds = [],
  indexedBlock,
  indexStale = false,
  onConnect,
  onRefresh,
  onExpire,
  onCreate,
}: HistoryProps) {
  const [filter, setFilter] = useState<"all" | "active" | "complete">("all");
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const manualRefreshInFlight = useRef(false);
  const refreshing = loading || manualRefreshing;
  const visibleSwaps = useMemo(
    () => swaps.filter((swap) => {
      const status = deriveSwapStatus(swap, chainTimestamp);
      if (filter === "active") return ["auction", "settlement", "refundable"].includes(status);
      if (filter === "complete") return ["settled", "refunded"].includes(status);
      return true;
    }),
    [filter, chainTimestamp, swaps],
  );

  async function refreshManually() {
    if (loading || manualRefreshInFlight.current) return;
    manualRefreshInFlight.current = true;
    setManualRefreshing(true);
    const feedbackDelay = new Promise<void>((resolve) => window.setTimeout(resolve, MINIMUM_REFRESH_FEEDBACK_MS));
    try {
      await onRefresh();
    } finally {
      await feedbackDelay;
      manualRefreshInFlight.current = false;
      setManualRefreshing(false);
    }
  }

  return (
    <section className="history-panel" aria-labelledby="history-title">
      <div className="history-heading">
        <div>
          <span className="eyebrow">Ethereum mainnet</span>
          <h1 id="history-title">History</h1>
        </div>
        {account ? (
          <button className="icon-button" type="button" onClick={() => void refreshManually()} disabled={refreshing} aria-busy={refreshing}>
            <RefreshIcon className={refreshing ? "spinning" : ""} /> Refresh
          </button>
        ) : null}
      </div>

      {account && indexedBlock !== undefined ? (
        <p className={`index-status${indexStale ? " stale" : ""}`} role="status">
          {indexStale ? "History index is catching up. Status may be outdated." : "History synchronized"}
          {` · block ${formatInteger(indexedBlock)}`}
        </p>
      ) : null}

      {!account ? (
        <div className="history-empty">
          <h3>Connect to see your history</h3>
          <p>Your swaps are read from the indexed Ethereum contract history.</p>
          <button className="secondary-button" type="button" onClick={onConnect}>Connect wallet</button>
        </div>
      ) : loading && swaps.length === 0 ? (
        <div className="history-loading" role="status">
          <div className="skeleton skeleton-wide" />
          <div className="skeleton" />
          <div className="skeleton skeleton-short" />
          <span>Loading indexed Chainjump history…</span>
        </div>
      ) : error ? (
        <div className="history-empty">
          <h3>History could not be loaded</h3>
          <p>{error}</p>
          <button className="secondary-button" type="button" onClick={() => void refreshManually()} disabled={refreshing} aria-busy={refreshing}>Try again</button>
        </div>
      ) : swaps.length === 0 ? (
        <div className="history-empty">
          <h3>No intents from this wallet</h3>
          <p>Your first intent will appear after it confirms.</p>
          <button className="secondary-button" type="button" onClick={onCreate}>Create a swap</button>
        </div>
      ) : (
        <>
          <div className="history-toolbar">
            <div className="filter-tabs" role="group" aria-label="Filter swaps">
              {(["all", "active", "complete"] as const).map((option) => (
                <button key={option} type="button" className={filter === option ? "active" : ""} onClick={() => setFilter(option)}>
                  {option[0]?.toUpperCase()}{option.slice(1)}
                </button>
              ))}
            </div>
            <span>{visibleSwaps.length} of {swaps.length} intent{swaps.length === 1 ? "" : "s"}</span>
          </div>
          <div className="swap-list">
            {visibleSwaps.map((swap) => (
              <SwapCard
                key={swap.swapId}
                swap={swap}
                nowSeconds={nowSeconds}
                chainTimestamp={chainTimestamp}
                expiring={expiringSwapId === swap.swapId || pendingRefundIds.includes(swap.swapId)}
                stale={indexStale}
                onExpire={() => onExpire(swap)}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

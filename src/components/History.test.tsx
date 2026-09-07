import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Address, Hash, Hex } from "viem";

import type { SwapHistory } from "../lib/history";
import { History } from "./History";

const ACCOUNT = "0x1111111111111111111111111111111111111111" as Address;
const TRANSACTION_HASH = `0x${"22".repeat(32)}` as Hash;
const SWAP_ID = `0x${"33".repeat(32)}` as Hex;

const NO_BID_SWAP: SwapHistory = {
  swapId: SWAP_ID,
  user: ACCOUNT,
  recipientAddress: "4".repeat(95),
  ethPrincipal: 1_000_000_000_000_000_000n,
  minimumXmrAmount: 2_000_000_000_000n,
  minimumPaymentHeight: 3_000_000n,
  randomxDifficulty: 400_000_000_000n,
  auctionEndTimestamp: 100,
  deadlineTimestamp: 3_700,
  events: [{
    kind: "created",
    transactionHash: TRANSACTION_HASH,
    blockNumber: 1n,
    logIndex: 0,
    timestamp: 39,
  }],
};

function renderHistory(swap: SwapHistory, nowSeconds: number, chainTimestamp = nowSeconds): string {
  return renderToStaticMarkup(
    <History
      account={ACCOUNT}
      swaps={[swap]}
      loading={false}
      error={null}
      nowSeconds={nowSeconds}
      chainTimestamp={chainTimestamp}
      expiringSwapId={null}
      onConnect={() => undefined}
      onRefresh={() => undefined}
      onExpire={() => undefined}
      onCreate={() => undefined}
    />,
  );
}

describe("History", () => {
  it("labels a stale index and disables refunds until it catches up", () => {
    const markup = renderToStaticMarkup(<History account={ACCOUNT} swaps={[NO_BID_SWAP]} loading={false} error={null}
      nowSeconds={200} chainTimestamp={200} expiringSwapId={null} indexStale={true} indexedBlock={100n} indexedAt={190000}
      onConnect={() => undefined} onRefresh={() => undefined} onExpire={() => undefined} onCreate={() => undefined} />);
    expect(markup).toContain("History index is catching up");
    expect(markup).toContain("Waiting for index update…");
    expect(markup).not.toContain("Claim refund");
    expect(markup).toContain("disabled");
  });
  it("does not offer a no-bid refund when only the browser clock has passed auction end", () => {
    const markup = renderHistory(NO_BID_SWAP, 200, 99);

    expect(markup).toContain("Updating status…");
    expect(markup).toContain("Waiting for an Ethereum update");
    expect(markup).not.toContain("Your intent was not filled.");
    expect(markup).not.toContain("Claim refund");
  });

  it("uses clear no-bid refund and minimum-received language", () => {
    const markup = renderHistory(NO_BID_SWAP, 100);

    expect(markup).toContain("Minimum received");
    expect(markup).not.toContain("Minimum quote");
    expect(markup).toContain("Your intent was not filled.");
    expect(markup).toContain("You can reclaim the ETH.");
    expect(markup).not.toContain("Expiration returns the principal to the intent creator.");
  });

  it("includes the solver bond when a winning bid expires", () => {
    const bidSwap: SwapHistory = {
      ...NO_BID_SWAP,
      events: [
        ...NO_BID_SWAP.events,
        {
          kind: "bid",
          transactionHash: `0x${"44".repeat(32)}` as Hash,
          blockNumber: 2n,
          logIndex: 0,
          timestamp: 100,
          solver: "0x5555555555555555555555555555555555555555" as Address,
          xmrAmount: 2_100_000_000_000n,
        },
      ],
    };
    const markup = renderHistory(bidSwap, NO_BID_SWAP.deadlineTimestamp);

    expect(markup).toContain("Best quote");
    expect(markup).toContain("You can reclaim the ETH and solver bond.");

    const staleMarkup = renderHistory(bidSwap, NO_BID_SWAP.deadlineTimestamp, 100);
    expect(staleMarkup).toContain("Updating status…");
    expect(staleMarkup).not.toContain("Claim refund");
  });

  it("shows completion when the refreshed snapshot includes settlement", () => {
    const settled: SwapHistory = {
      ...NO_BID_SWAP,
      events: [
        ...NO_BID_SWAP.events,
        {
          kind: "settled",
          transactionHash: `0x${"55".repeat(32)}` as Hash,
          blockNumber: 3n,
          logIndex: 0,
        },
      ],
    };
    const markup = renderHistory(settled, 200, 150);

    expect(markup).toContain("Completed");
    expect(markup).not.toContain("Claim refund");
    expect(markup).not.toContain("Updating status…");
  });
});

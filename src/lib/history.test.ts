import { describe, expect, it } from "vitest";

import { deriveSwapStatus, type SwapHistory } from "./history";

const BASE_SWAP: SwapHistory = {
  swapId: `0x${"11".repeat(32)}`,
  user: "0x1111111111111111111111111111111111111111",
  recipientAddress: "4".repeat(95),
  ethPrincipal: 1n,
  minimumXmrAmount: 1n,
  minimumPaymentHeight: 1n,
  randomxDifficulty: 1n,
  auctionEndTimestamp: 100,
  deadlineTimestamp: 200,
  events: [
    {
      kind: "created",
      transactionHash: `0x${"22".repeat(32)}`,
      blockNumber: 1n,
      logIndex: 0,
    },
  ],
};

describe("swap lifecycle derivation", () => {
  it("derives auction and no-bid refund states", () => {
    expect(deriveSwapStatus(BASE_SWAP, 99)).toBe("auction");
    expect(deriveSwapStatus(BASE_SWAP, 100)).toBe("refundable");
  });

  it("derives winning settlement and deadline refund states", () => {
    const bidSwap: SwapHistory = {
      ...BASE_SWAP,
      events: [
        ...BASE_SWAP.events,
        {
          kind: "bid",
          transactionHash: `0x${"33".repeat(32)}`,
          blockNumber: 2n,
          logIndex: 0,
        },
      ],
    };
    expect(deriveSwapStatus(bidSwap, 100)).toBe("settlement");
    expect(deriveSwapStatus(bidSwap, 200)).toBe("refundable");
  });

  it("prioritizes terminal events", () => {
    const settled: SwapHistory = {
      ...BASE_SWAP,
      events: [
        ...BASE_SWAP.events,
        {
          kind: "settled",
          transactionHash: `0x${"44".repeat(32)}`,
          blockNumber: 3n,
          logIndex: 0,
        },
      ],
    };
    expect(deriveSwapStatus(settled, 1_000)).toBe("settled");
  });
});

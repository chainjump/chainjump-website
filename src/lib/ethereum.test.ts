import { describe, expect, it } from "vitest";

import { maximumIntentValue } from "./ethereum";

describe("maximum intent value", () => {
  it("reserves twice the estimated create-intent fee", () => {
    expect(maximumIntentValue(1_000_000_000_000_000_000n, 100_000n, 10_000_000_000n)).toBe(
      998_000_000_000_000_000n,
    );
  });

  it("rejects a balance that cannot cover the gas reserve", () => {
    expect(() => maximumIntentValue(1_000n, 100n, 10n)).toThrow("too low");
  });
});

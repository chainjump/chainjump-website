import { describe, expect, it } from "vitest";

import { validateMoneroAddress } from "./monero";

const STANDARD =
  "4ADT1BtbxqEWeMKp9GgPr2NeyJXXtNxvoDawpyA4WpzFcGcoHUvXeijE66DNfohE9r1bQYaBiQjEtKE7CtkTdLwiDznFzra";
const SUBADDRESS =
  "8AW7SotwFrqfAKnibspuuhfowW4g3asvpQvdrTmPcpNr2GmXPtBBSxUPZQATAt8Vw2hiX9GDyxB4tMNgHjwt8qYsCeFDVvn";

describe("guest-compatible Monero address validation", () => {
  it("accepts the same mainnet vectors as the Rust solver", () => {
    expect(validateMoneroAddress(STANDARD)).toEqual({ address: STANDARD, kind: "standard" });
    expect(validateMoneroAddress(SUBADDRESS)).toEqual({ address: SUBADDRESS, kind: "subaddress" });
  });

  it("normalizes surrounding clipboard whitespace", () => {
    expect(validateMoneroAddress(`  ${SUBADDRESS}\n`).address).toBe(SUBADDRESS);
  });

  it("rejects corrupt, truncated, and non-Base58 addresses", () => {
    expect(() => validateMoneroAddress(`${STANDARD.slice(0, -1)}1`)).toThrow("checksum");
    expect(() => validateMoneroAddress(STANDARD.slice(1))).toThrow("95-character");
    expect(() => validateMoneroAddress(`${STANDARD.slice(0, -1)}0`)).toThrow("non-Base58");
  });
});

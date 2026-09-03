import { ed25519 } from "@noble/curves/ed25519.js";
import { keccak_256 } from "@noble/hashes/sha3.js";

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const FULL_BLOCK_CHARACTERS = 11;
const FULL_BLOCK_BYTES = 8;
const ADDRESS_BYTES = 69;
const ADDRESS_PAYLOAD_BYTES = 65;
const MAINNET_STANDARD_PREFIX = 18;
const MAINNET_SUBADDRESS_PREFIX = 42;
const UINT64_MAX = (1n << 64n) - 1n;

export type MoneroAddressKind = "standard" | "subaddress";

export interface ValidatedMoneroAddress {
  address: string;
  kind: MoneroAddressKind;
}
function decodeBase58Block(encoded: string, outputBytes: number): Uint8Array {
  let value = 0n;
  for (const character of encoded) {
    const digit = BASE58_ALPHABET.indexOf(character);
    if (digit < 0) {
      throw new Error("Address contains a non-Base58 character.");
    }
    value = value * 58n + BigInt(digit);
    if (value > UINT64_MAX) {
      throw new Error("Address contains an overflowing Base58 block.");
    }
  }

  const maximum = 1n << BigInt(outputBytes * 8);
  if (value >= maximum) {
    throw new Error("Address contains an out-of-range Base58 block.");
  }

  const decoded = new Uint8Array(outputBytes);
  for (let index = outputBytes - 1; index >= 0; index -= 1) {
    decoded[index] = Number(value & 0xffn);
    value >>= 8n;
  }
  return decoded;
}

function decodeAddress(address: string): Uint8Array {
  const decoded = new Uint8Array(ADDRESS_BYTES);
  for (let block = 0; block < 8; block += 1) {
    const encodedOffset = block * FULL_BLOCK_CHARACTERS;
    const decodedOffset = block * FULL_BLOCK_BYTES;
    decoded.set(
      decodeBase58Block(
        address.slice(encodedOffset, encodedOffset + FULL_BLOCK_CHARACTERS),
        FULL_BLOCK_BYTES,
      ),
      decodedOffset,
    );
  }
  decoded.set(decodeBase58Block(address.slice(88), 5), 64);
  return decoded;
}

function bytesEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= (left[index] ?? 0) ^ (right[index] ?? 0);
  }
  return difference === 0;
}

function validatePoint(encoded: Uint8Array, label: string): void {
  try {
    const point = ed25519.Point.fromBytes(encoded, false);
    if (!bytesEqual(point.toBytes(), encoded)) {
      throw new Error("noncanonical");
    }
    if (!point.isTorsionFree()) {
      throw new Error("not prime order");
    }
    if (point.is0()) {
      throw new Error("identity");
    }
  } catch {
    throw new Error(`Address has an invalid ${label} key.`);
  }
}

/** Validate the exact Monero address domain accepted by the fixed Chainjump guest. */
export function validateMoneroAddress(input: string): ValidatedMoneroAddress {
  const address = input.trim();
  if (address.length !== 95 || !/^[\x00-\x7F]+$/.test(address)) {
    throw new Error("Use a 95-character Monero mainnet address or subaddress.");
  }

  const decoded = decodeAddress(address);
  const checksum = keccak_256(decoded.slice(0, ADDRESS_PAYLOAD_BYTES)).slice(0, 4);
  if (!bytesEqual(decoded.slice(ADDRESS_PAYLOAD_BYTES), checksum)) {
    throw new Error("Monero address checksum does not match.");
  }

  let kind: MoneroAddressKind;
  if (decoded[0] === MAINNET_STANDARD_PREFIX) {
    kind = "standard";
  } else if (decoded[0] === MAINNET_SUBADDRESS_PREFIX) {
    kind = "subaddress";
  } else {
    throw new Error("Only Monero mainnet standard addresses and subaddresses are supported.");
  }

  validatePoint(decoded.slice(1, 33), "public spend");
  validatePoint(decoded.slice(33, 65), "public view");
  return { address, kind };
}

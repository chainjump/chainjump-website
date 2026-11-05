import { onionHostname } from "../../site.json";

export const MATRIX_CHAT_URL = "https://matrix.to/#/#chainjump:matrix.org";
export const TOR_ORIGIN = `http://${onionHostname}`;
export const DOCS_ORIGIN = typeof window !== "undefined" && window.location.hostname === onionHostname
  ? `http://docs.${onionHostname}`
  : "https://docs.chainjump.org";

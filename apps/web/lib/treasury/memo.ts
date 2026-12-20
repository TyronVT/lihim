import { hash } from "@stellar/stellar-sdk";

const PREFIX = "#memo=";

/** SHA-256 of the exact UTF-8 text, the same as the CLI's. This is all the contract stores of a memo. */
export function memoHash(text: string): Uint8Array {
  return hash(new TextEncoder().encode(text));
}

/** The memo for a link. Browsers do not send what is after "#" to a server. */
export function memoFragment(text: string): string {
  // Half of a surrogate pair cannot be encoded. The hash also counts it as U+FFFD.
  return PREFIX + encodeURIComponent(text.toWellFormed());
}

/** The memo in `location.hash`, or null if there is none or it is damaged. */
export function memoFromFragment(fragment: string): string | null {
  if (!fragment.startsWith(PREFIX)) return null;
  try {
    return decodeURIComponent(fragment.slice(PREFIX.length));
  } catch {
    return null;
  }
}

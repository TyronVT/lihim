"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { memoFromFragment, memoHash } from "@/lib/treasury/memo";
import { toHex } from "@/lib/treasury/vote-store";

function onHashChange(notify: () => void) {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
}

export interface MemoCheckState {
  /** What the network keeps of the memo. */
  expected: string;
  /** The memo in the link, also when it is not the right one. */
  linked: string | null;
  /** The text in the field: typed, or from a link that has the wrong one. */
  text: string;
  setTyped: (text: string) => void;
  /** The memo of this proposal, when the link or the field has it. */
  known: string | null;
}

/** Compares a memo text, from the link or typed in, with the hash in the contract. */
export function useMemoCheck(hash: Uint8Array): MemoCheckState {
  const fragment = useSyncExternalStore(onHashChange, () => window.location.hash, () => "");
  const linked = memoFromFragment(fragment);
  const [typed, setTyped] = useState<string | null>(null);
  const text = typed ?? linked ?? "";
  const expected = toHex(hash);
  const known = useMemo(
    () => [linked, text].find((memo) => memo && toHex(memoHash(memo)) === expected) ?? null,
    [linked, text, expected],
  );
  return { expected, linked, text, setTyped, known };
}

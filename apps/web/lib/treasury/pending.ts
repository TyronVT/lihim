import { TransactionBuilder, scValToNative } from "@stellar/stellar-sdk";
import { NETWORK, server } from "./client";

/** A signed transaction with no clear result yet. */
export interface PendingTx {
  hash: string;
  /** Network time in seconds after which the network cannot accept it any more. 0: no such time. */
  until: number;
}

export type Outcome =
  | { status: "done"; returned: unknown }
  /** The network has it and refused it. */
  | { status: "refused" }
  /** Its time is over and the network does not have it. */
  | { status: "never" }
  /** The network cannot say any more. */
  | { status: "unknown" };

export function pendingOf(signedXdr: string): PendingTx {
  const tx = TransactionBuilder.fromXdr(signedXdr, NETWORK.networkPassphrase);
  const hash = Array.from(tx.hash(), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return { hash, until: "timeBounds" in tx ? Number(tx.timeBounds?.maxTime ?? 0) : 0 };
}

/** A node keeps transactions for a day or more. A transaction is valid for some minutes, so an hour is enough. */
const MARGIN = 3_600;

/** What happened to a transaction, or null if it can still go through. */
export async function outcomeOf({ hash, until }: PendingTx, rpc: Pick<typeof server, "getTransaction"> = server): Promise<Outcome | null> {
  const found = await rpc.getTransaction(hash);
  if (found.status === "SUCCESS") {
    return { status: "done", returned: found.returnValue && scValToNative(found.returnValue) };
  }
  if (found.status === "FAILED") return { status: "refused" };
  if (!until || Number(found.oldestLedgerCloseTime) > until - MARGIN) return { status: "unknown" };
  return Number(found.latestLedgerCloseTime) > until ? { status: "never" } : null;
}

const keyOf = (name: string) => `lihim:tx:v1:${name}`;

/** Kept in this tab, so that a reload does not lose a transaction that is on its way. */
export function rememberPending(name: string, pending: PendingTx | null): void {
  try {
    if (pending) sessionStorage.setItem(keyOf(name), JSON.stringify(pending));
    else sessionStorage.removeItem(keyOf(name));
  } catch {
    // Storage blocked: only a reload loses it.
  }
}

export function rememberedPending(name: string): PendingTx | null {
  try {
    const { hash, until } = JSON.parse(sessionStorage.getItem(keyOf(name)) ?? "null") ?? {};
    return /^[0-9a-f]{64}$/.test(hash) && Number.isFinite(until) ? { hash, until } : null;
  } catch {
    return null;
  }
}

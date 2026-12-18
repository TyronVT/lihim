import { scValToNative, type rpc } from "@stellar/stellar-sdk";
import type { Config } from "./contract.js";

export interface HistoryOptions {
  /** First ledger to read. Default: the oldest the RPC still has. Not used with `cursor`. */
  startLedger?: number;
  /** Most events to return, oldest first. Default 100. */
  limit?: number;
  /** Continue from a previous page. Throws if the RPC no longer has that ledger. */
  cursor?: string;
}

export interface History {
  events: TreasuryEvent[];
  /** Pass as `cursor` for the next page. Unset when everything up to `latestLedger` was read. */
  cursor?: string;
  /** The oldest ledger the RPC still has events for. */
  oldestLedger: number;
  latestLedger: number;
  /** True if `startLedger` is older than that, so earlier events are missing from this result. */
  truncated: boolean;
}

export interface EventMeta {
  ledger: number;
  /** ISO 8601 time the ledger closed. */
  at: string;
  txHash: string;
}

/** The contract's events by topic name. `id` is the proposal's id. */
export interface TreasuryEventFields {
  deposit: { from: string; amount: bigint };
  proposed: {
    id: bigint;
    proposer: string;
    recipient: string;
    amount: bigint;
    memo_hash: Uint8Array;
    voting_ends: bigint;
  };
  proposed_config: {
    id: bigint;
    proposer: string;
    members: string[];
    config: Config;
    memo_hash: Uint8Array;
    voting_ends: bigint;
  };
  committed: { id: bigint; member: string; commits: number };
  revealed: { id: bigint; member: string; approve: boolean };
  approved: { id: bigint; approvals: number };
  cancel_vote: { id: bigint; member: string; cancels: number };
  cancelled: { id: bigint; cancels: number };
  executed: { id: bigint; recipient: string; amount: bigint };
  config_changed: { id: bigint; members: string[]; config: Config };
}

/** Narrow on `type`. An event this version does not know comes back as "unknown", undecoded. */
export type TreasuryEvent = EventMeta &
  (
    | { [T in keyof TreasuryEventFields]: { type: T } & TreasuryEventFields[T] }[keyof TreasuryEventFields]
    | { type: "unknown"; topics: unknown[]; data: unknown }
  );

/** Field names in the contract's order: the topic field, then the data fields. */
const FIELDS: { [T in keyof TreasuryEventFields]: (keyof TreasuryEventFields[T])[] } = {
  deposit: ["from", "amount"],
  proposed: ["id", "proposer", "recipient", "amount", "memo_hash", "voting_ends"],
  proposed_config: ["id", "proposer", "members", "config", "memo_hash", "voting_ends"],
  committed: ["id", "member", "commits"],
  revealed: ["id", "member", "approve"],
  approved: ["id", "approvals"],
  cancel_vote: ["id", "member", "cancels"],
  cancelled: ["id", "cancels"],
  executed: ["id", "recipient", "amount"],
  config_changed: ["id", "members", "config"],
};

function decode({ ledger, ledgerClosedAt: at, txHash, topic, value }: rpc.Api.EventResponse): TreasuryEvent {
  const meta: EventMeta = { ledger, at, txHash };
  const topics: unknown[] = topic.map((t) => scValToNative(t));
  const data: unknown = scValToNative(value);
  const type = String(topics[0]);
  const names = Object.hasOwn(FIELDS, type) ? FIELDS[type as keyof TreasuryEventFields] : [];
  const values = [...topics.slice(1), ...(Array.isArray(data) ? data : [])];
  if (names.length === 0 || names.length !== values.length) return { ...meta, type: "unknown", topics, data };
  return { ...meta, type, ...Object.fromEntries(names.map((name, i) => [name, values[i]])) } as TreasuryEvent;
}

/** A cursor starts with the ledger number in the upper 32 bits of a 64-bit id. */
function ledgerOf(cursor: string): number {
  const id = /^(\d+)-\d+$/.exec(cursor)?.[1];
  if (!id) throw new Error(`"${cursor}" is not a history cursor`);
  return Number(BigInt(id) >> 32n);
}

/** The most events the RPC returns per request. */
const PAGE_MAX = 10_000;

export async function getHistory(
  server: rpc.Server,
  contractId: string,
  { startLedger, limit = 100, cursor }: HistoryOptions,
): Promise<History> {
  if (!Number.isInteger(limit) || limit < 1) throw new Error("limit must be a whole number, 1 or more");
  const filters: rpc.Api.EventFilter[] = [{ type: "contract", contractIds: [contractId] }];
  const events: TreasuryEvent[] = [];
  let truncated = false;
  let { oldestLedger, latestLedger } = await server.getHealth();

  for (let refusals = 0; ; ) {
    const from = cursor ? ledgerOf(cursor) : Math.max(startLedger ?? 0, oldestLedger);
    if (cursor && from < oldestLedger) {
      throw new Error(
        `the cursor has expired: it points to ledger ${from}, but the RPC only has events from ledger ${oldestLedger}. Read again without a cursor`,
      );
    }
    if (!cursor) {
      truncated = startLedger !== undefined && startLedger < oldestLedger;
      if (from > latestLedger) return { events, oldestLedger, latestLedger, truncated }; // nothing there yet
    }

    const pageLimit = Math.min(limit - events.length, PAGE_MAX);
    let page: rpc.Api.GetEventsResponse;
    try {
      page = await server.getEvents(
        cursor ? { filters, cursor, limit: pageLimit } : { filters, startLedger: from, limit: pageLimit },
      );
    } catch (e) {
      // The SDK throws the RPC's error as a plain object, not an Error.
      const { message } = e as { message: string };
      // The window moves with every ledger, so it can pass `from` between the two requests.
      if (/ledger range/.test(message) && ++refusals < 3) {
        ({ oldestLedger, latestLedger } = await server.getHealth());
        continue;
      }
      throw new Error(`the RPC could not return events from ledger ${from}: ${message}`, { cause: e });
    }

    events.push(...page.events.map(decode));
    ({ cursor, oldestLedger, latestLedger } = page);
    // A request scans about 10,000 ledgers. Its cursor is the last event if the page is full, else the end of the scan.
    const pageIsFull = page.events.at(-1)?.id === cursor;
    if (!pageIsFull && ledgerOf(cursor) >= latestLedger) return { events, oldestLedger, latestLedger, truncated };
    if (events.length >= limit) return { events, cursor, oldestLedger, latestLedger, truncated };
  }
}

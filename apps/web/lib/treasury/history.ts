import { formatAmount, type TreasuryEvent, type TreasuryStatus } from "@lihim/treasury";
import { groupDigits, truncateMiddle } from "@/lib/format";
import { openTreasury } from "./client";
import { treasuryCopy } from "./copy";

/** "truncated": the RPC no longer has older events. "funds": only some funds have no event here. */
export type Missing = "truncated" | "funds" | null;

export interface Activity {
  /** Every event the RPC still has, newest first. */
  events: TreasuryEvent[];
  missing: Missing;
  /** About how many days the RPC keeps events. */
  keptDays: number;
}

type ActivityState = Pick<TreasuryStatus, "contractId" | "balance" | "proposalCount">;

/**
 * Reads all the events that the RPC still has. The SDK pages forward from the oldest one, so only
 * the end of the last page is the newest activity: follow the cursor to the end first.
 * `state` is the treasury as read just before this.
 */
export async function loadActivity(state: ActivityState): Promise<Activity> {
  const treasury = openTreasury(state.contractId);
  const events: TreasuryEvent[] = [];
  let cursor: string | undefined;
  let ledgers: number;
  do {
    const page = await treasury.getHistory({ limit: 10_000, cursor });
    events.push(...page.events);
    cursor = page.cursor;
    ledgers = page.latestLedger - page.oldestLedger;
  } while (cursor);
  return {
    missing: missingActivity(events, state),
    events: events.reverse(),
    keptDays: Math.max(1, Math.round((ledgers * 5) / 86_400)), // a ledger closes about every 5 seconds
  };
}

/**
 * The RPC does not say when the treasury was created, so compare the events with the state.
 * Everything about a proposal comes after its "proposed" event and ids start at 1. With proposal 1
 * in the list, only deposits can be missing, and then the balance is more than the events add up to.
 */
export function missingActivity(events: TreasuryEvent[], state: ActivityState): Missing {
  const hasFirst = events.some((e) => (e.type === "proposed" || e.type === "proposed_config") && e.id === 1n);
  if (state.proposalCount > 0n && !hasFirst) return "truncated";
  let net = 0n;
  for (const e of events) {
    if (e.type === "deposit") net += e.amount;
    if (e.type === "executed" && e.recipient !== state.contractId) net -= e.amount;
  }
  return state.balance > net ? "funds" : null;
}

const say = treasuryCopy.history.event;
const short = (address: string) => truncateMiddle(address, 4, 4);

/** One event as a sentence. An event that a later contract version adds must not break the page. */
export function describeEvent(event: TreasuryEvent, tokenCode: string): string {
  const amount = (value: bigint) => `${groupDigits(formatAmount(value))} ${tokenCode}`;
  switch (event.type) {
    case "deposit":
      return say.deposit(short(event.from), amount(event.amount));
    case "proposed":
      return say.proposed(event.id, short(event.proposer), amount(event.amount), short(event.recipient));
    case "proposed_config":
      return say.proposedConfig(event.id, short(event.proposer));
    case "committed":
      return say.committed(event.id, short(event.member));
    case "revealed":
      return say.revealed(event.id, short(event.member), event.approve);
    case "approved":
      return say.approved(event.id, event.approvals);
    case "cancel_vote":
      return say.cancelVote(event.id, short(event.member));
    case "cancelled":
      return say.cancelled(event.id, event.cancels);
    case "executed":
      return say.executed(event.id, amount(event.amount), short(event.recipient));
    case "config_changed":
      return say.configChanged(event.id);
    default:
      return say.unknown;
  }
}

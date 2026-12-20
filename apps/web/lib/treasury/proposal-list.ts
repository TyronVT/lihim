import type { ProposalState } from "@lihim/treasury";
import { ledgerTime } from "./client";
import { paymentIssues } from "./execute";
import { actionsFor, loadAccountVotes, loadProposal, stepEnds, type AccountVotes } from "./proposals";

/** Proposals per page. The contract has no list call, so each one is a separate read. */
export const PROPOSAL_PAGE = 10;

/** The account whose actions the list shows. */
export interface Viewer {
  address: string;
  isMember: boolean;
}

/** `proposal` is null if this one could not be read. */
export type ProposalRow = { id: bigint; proposal: ProposalState; votes: AccountVotes } | { id: bigint; proposal: null };

const NO_VOTES: AccountVotes = { vote: undefined, votedToCancel: false };

/** Voting, Revealing, Approved or Executable. */
export const isOpen = (proposal: ProposalState): boolean => stepEnds(proposal) !== null;

/** Ids run from 1 to `count`. */
export function newestIds(count: bigint, limit: number): bigint[] {
  return Array.from({ length: Math.min(limit, Number(count)) }, (_, i) => count - BigInt(i));
}

/** Pages that are read without a "Show more", so that a flood of proposals cannot stop the screen. */
const MAX_AUTO = 5 * PROPOSAL_PAGE;

/**
 * Reads the newest `limit` ids, and then older pages for as long as the last page has a proposal that
 * can still need a vote, a reveal or a payment.
 * shortcut: an open proposal behind a page of 10 closed ones is not found, because the contract has no list of open ones.
 */
export async function readNewest<T>(
  count: bigint,
  limit: number,
  read: (ids: bigint[]) => Promise<T[]>,
  isOpenRow: (row: T) => boolean,
): Promise<T[]> {
  const rows = await read(newestIds(count, limit));
  while (rows.length < count && rows.length < MAX_AUTO && rows.slice(-PROPOSAL_PAGE).some(isOpenRow)) {
    rows.push(...(await read(newestIds(count - BigInt(rows.length), PROPOSAL_PAGE))));
  }
  return rows;
}

/**
 * The newest proposals, newest first, with at least `limit` of them. One that cannot be read does not stop the others.
 * `settled` keeps the proposals that cannot change, so that the next call does not read them again.
 */
export async function loadProposalRows(
  contractId: string,
  count: bigint,
  limit: number,
  viewer: Viewer | null,
  settled: Map<bigint, ProposalState>,
): Promise<ProposalRow[]> {
  if (count === 0n) return [];
  const now = await ledgerTime();
  let failure: unknown;
  const readOne = async (id: bigint): Promise<ProposalRow> => {
    const known = settled.get(id);
    if (known) return { id, proposal: known, votes: NO_VOTES };
    try {
      const [proposal, votes] = await Promise.all([
        loadProposal(contractId, id),
        viewer?.isMember ? loadAccountVotes(contractId, id, viewer.address) : NO_VOTES,
      ]);
      // Votes can be revealed until `reveal_ends`, also after the outcome is known.
      if (!isOpen(proposal) && now >= proposal.reveal_ends) settled.set(id, proposal);
      return { id, proposal, votes };
    } catch (error) {
      failure = error;
      return { id, proposal: null };
    }
  };
  const rows = await readNewest(
    count,
    limit,
    (ids) => Promise.all(ids.map(readOne)),
    ({ proposal }) => proposal !== null && isOpen(proposal),
  );
  if (rows.every(({ proposal }) => proposal === null)) throw failure;
  return rows;
}

export interface Task {
  proposal: ProposalState;
  action: "vote" | "reveal" | "execute" | "executeChange";
  /** The last moment for it, in ledger time. */
  until: bigint;
}

export interface ProposalListItem {
  row: ProposalRow;
  /** What the viewer must know about it: a vote to cancel is possible, or why a payment cannot be sent now. */
  mark?: "canCancel" | "overCap" | "lowBalance";
}

/**
 * Splits the proposals for the viewer: `tasks` are the ones that wait for them, the most urgent
 * first. The others stay newest first. A vote to cancel is possible but nobody waits for it, and a
 * payment that the contract would refuse now is no task either.
 */
export function sortForViewer(
  rows: ProposalRow[],
  viewer: Viewer | null,
  treasury: Parameters<typeof paymentIssues>[2],
  now: bigint,
): { tasks: Task[]; others: ProposalListItem[] } {
  const tasks: Task[] = [];
  const others: ProposalListItem[] = [];
  for (const row of rows) {
    const { proposal } = row;
    const action = proposal ? actionsFor(proposal, viewer && { isMember: viewer.isMember, votes: row.votes }, now)[0] : undefined;
    if (!proposal || !action) {
      others.push({ row });
      continue;
    }
    const until = (action === "reveal" ? proposal.reveal_ends : stepEnds(proposal)) ?? 0n;
    if (action === "cancel") others.push({ row, mark: "canCancel" });
    else if (action !== "execute") tasks.push({ proposal, action, until });
    else if (proposal.kind.tag === "ConfigChange") tasks.push({ proposal, action: "executeChange", until });
    else {
      const [issue] = paymentIssues(proposal.kind.values[0].amount, until, treasury, now);
      if (issue) others.push({ row, mark: issue.kind === "lowBalance" ? "lowBalance" : "overCap" });
      else tasks.push({ proposal, action, until });
    }
  }
  return { tasks: tasks.sort((a, b) => Number(a.until - b.until)), others };
}

/** How many proposals are open. `atLeast` is true if not every proposal was read. `revealing` are the ids with votes to reveal. */
export async function countOpenProposals(
  contractId: string,
  count: bigint,
): Promise<{ open: number; atLeast: boolean; revealing: bigint[] }> {
  const reads = await readNewest(
    count,
    PROPOSAL_PAGE,
    (ids) => Promise.all(ids.map((id) => loadProposal(contractId, id).catch(() => null))),
    (proposal) => proposal !== null && isOpen(proposal),
  );
  const proposals = reads.filter((proposal) => proposal !== null);
  return {
    open: proposals.filter(isOpen).length,
    atLeast: count > BigInt(reads.length) || proposals.length < reads.length,
    revealing: proposals.filter(({ phase, commits, approvals, rejections }) => phase === "Revealing" && commits > approvals + rejections).map(({ id }) => id),
  };
}

/** How many of these proposals have a sealed vote of `member`. One that cannot be read does not count. */
export async function countSealed(contractId: string, ids: bigint[], member: string): Promise<number> {
  const reads = await Promise.allSettled(ids.map((id) => loadAccountVotes(contractId, id, member)));
  return reads.filter((read) => read.status === "fulfilled" && read.value.vote?.tag === "Committed").length;
}

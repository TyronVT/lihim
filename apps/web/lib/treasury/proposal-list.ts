import type { ProposalState } from "@lihim/treasury";
import { ledgerTime } from "./client";
import { actionsFor, loadAccountVotes, loadProposal, stepEnds, type AccountVotes, type ProposalAction } from "./proposals";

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

/**
 * The newest proposals, newest first. One that cannot be read does not stop the others.
 * `settled` keeps the proposals that cannot change, so that the next call does not read them again.
 */
export async function loadProposalRows(
  contractId: string,
  count: bigint,
  limit: number,
  viewer: Viewer | null,
  settled: Map<bigint, ProposalState>,
): Promise<ProposalRow[]> {
  const ids = newestIds(count, limit);
  if (ids.length === 0) return [];
  const now = await ledgerTime();
  const rows = await Promise.allSettled(
    ids.map(async (id): Promise<ProposalRow> => {
      const known = settled.get(id);
      if (known) return { id, proposal: known, votes: NO_VOTES };
      const [proposal, votes] = await Promise.all([
        loadProposal(contractId, id),
        viewer?.isMember ? loadAccountVotes(contractId, id, viewer.address) : NO_VOTES,
      ]);
      // Votes can be revealed until `reveal_ends`, also after the outcome is known.
      if (!isOpen(proposal) && now >= proposal.reveal_ends) settled.set(id, proposal);
      return { id, proposal, votes };
    }),
  );
  if (rows.every(({ status }) => status === "rejected")) throw (rows[0] as PromiseRejectedResult).reason;
  return rows.map((row, i) => (row.status === "fulfilled" ? row.value : { id: ids[i]!, proposal: null }));
}

export interface ProposalListItem {
  row: ProposalRow;
  action: ProposalAction | undefined;
}

/** Adds what the viewer can do now, and puts the proposals that wait for the viewer first. */
export function arrange(rows: ProposalRow[], viewer: Viewer | null, now: bigint): ProposalListItem[] {
  return rows
    .map((row) => ({
      row,
      action: row.proposal ? actionsFor(row.proposal, viewer && { isMember: viewer.isMember, votes: row.votes }, now)[0] : undefined,
    }))
    .sort((a, b) => Number(Boolean(b.action)) - Number(Boolean(a.action)));
}

/** How many proposals are open. `atLeast` is true if not every proposal was read. */
export async function countOpenProposals(contractId: string, count: bigint): Promise<{ open: number; atLeast: boolean }> {
  const reads = await Promise.allSettled(newestIds(count, PROPOSAL_PAGE).map((id) => loadProposal(contractId, id)));
  return {
    open: reads.filter((read) => read.status === "fulfilled" && isOpen(read.value)).length,
    atLeast: count > BigInt(PROPOSAL_PAGE) || reads.some(({ status }) => status === "rejected"),
  };
}

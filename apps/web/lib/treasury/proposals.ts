import { resultOf, type ProposalState, type Vote } from "@lihim/treasury";
import { openTreasury } from "./client";

/** What one account did on a proposal. */
export interface AccountVotes {
  /** Undefined: no vote was sealed. "Committed" hides the choice; "Revealed" holds it. */
  vote: Vote | undefined;
  votedToCancel: boolean;
}

export async function loadProposal(contractId: string, id: bigint): Promise<ProposalState> {
  return openTreasury(contractId).getProposalStatus(id);
}

export async function loadAccountVotes(contractId: string, id: bigint, address: string): Promise<AccountVotes> {
  const treasury = openTreasury(contractId);
  const [vote, votedToCancel] = await Promise.all([
    treasury.vote({ proposal_id: id, member: address }).then(resultOf),
    treasury.cancel_vote({ proposal_id: id, member: address }).then(resultOf),
  ]);
  return { vote: vote ?? undefined, votedToCancel };
}

export type ProposalAction = "vote" | "reveal" | "cancel" | "execute";

/**
 * What an account can do on a proposal now, the main action first. `now` is ledger time.
 * Reveals stay open until `reveal_ends` even after the proposal is approved or rejected.
 * `votes` is null with no wallet connected; then nothing can be signed.
 */
export function actionsFor(
  proposal: Pick<ProposalState, "phase" | "voting_ends" | "reveal_ends">,
  account: { isMember: boolean; votes: AccountVotes } | null,
  now: bigint,
): ProposalAction[] {
  if (!account) return [];
  const { isMember, votes } = account;
  const actions: ProposalAction[] = [];
  if (proposal.phase === "Executable") actions.push("execute");
  if (!isMember) return actions;
  if (proposal.phase === "Voting" && now < proposal.voting_ends && !votes.vote) actions.push("vote");
  if (proposal.phase === "Approved" && !votes.votedToCancel) actions.push("cancel");
  if (votes.vote?.tag === "Committed" && now >= proposal.voting_ends && now < proposal.reveal_ends) {
    // While reveals decide the outcome, revealing comes first.
    if (proposal.phase === "Approved" || proposal.phase === "Executable") actions.push("reveal");
    else actions.unshift("reveal");
  }
  return actions;
}

/** When the proposal's current step ends, in ledger time, or null if it is in a final state. */
export function stepEnds(proposal: ProposalState): bigint | null {
  switch (proposal.phase) {
    case "Voting":
      return proposal.voting_ends;
    case "Revealing":
      return proposal.reveal_ends;
    case "Approved":
      return proposal.executable_from ?? null;
    case "Executable":
      return proposal.expires_at ?? null;
    default:
      return null;
  }
}

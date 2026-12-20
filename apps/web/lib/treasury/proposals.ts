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

/** A new proposal can be missing for some seconds, because an RPC node can be a ledger behind. */
export async function untilReadable(contractId: string, id: bigint): Promise<void> {
  for (let tries = 0; tries < 8; tries++) {
    if (await loadProposal(contractId, id).catch(() => null)) return;
    await new Promise((resolve) => setTimeout(resolve, 1_500));
  }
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

/** Why `actionsFor` has nothing for a connected account on an open proposal. */
export function whyNoAction(
  phase: ProposalState["phase"],
  { isMember, votes }: { isMember: boolean; votes: AccountVotes },
): "notMember" | "sealed" | "didNotVote" | "revealed" | "votedToCancel" {
  if (!isMember) return "notMember";
  if (phase === "Approved") return "votedToCancel";
  if (!votes.vote) return "didNotVote";
  return votes.vote.tag === "Revealed" ? "revealed" : "sealed";
}

/** The number in a link. Ids are u64 and start at 1; anything else is null, so no link has two spellings. */
export function parseProposalId(text: string): bigint | null {
  if (!/^[1-9]\d{0,19}$/.test(text)) return null;
  const id = BigInt(text);
  return id < 1n << 64n ? id : null;
}

export interface MemberVotes extends AccountVotes {
  member: string;
}

/** What each member did. Skips the reads that the proposal's own counts already answer. */
export async function loadMemberVotes(contractId: string, proposal: ProposalState, members: string[]): Promise<MemberVotes[]> {
  const treasury = openTreasury(contractId);
  return Promise.all(
    members.map(async (member) => {
      const key = { proposal_id: proposal.id, member };
      const [vote, votedToCancel] = await Promise.all([
        proposal.commits > 0 ? treasury.vote(key).then(resultOf) : undefined,
        proposal.cancels > 0 ? treasury.cancel_vote(key).then(resultOf) : false,
      ]);
      return { member, vote: vote ?? undefined, votedToCancel };
    }),
  );
}

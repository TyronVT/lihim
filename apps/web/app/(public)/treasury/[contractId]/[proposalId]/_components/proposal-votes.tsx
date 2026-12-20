import { Icon, Panel, type IconName } from "@/components";
import { treasuryCopy } from "@/lib/treasury/copy";
import type { MemberVotes } from "@/lib/treasury/proposals";
import type { ProposalState, Vote } from "@lihim/treasury";
import { Address } from "../../../_components/address";
import { Fact, Facts } from "./facts";
import { Segments } from "./segments";

const copy = treasuryCopy.proposal;

function voteWords(vote: Vote | undefined, isVoting: boolean): { icon?: IconName; words: string } {
  if (!vote) return { words: isVoting ? copy.memberVote.noneYet : copy.memberVote.none };
  if (vote.tag === "Committed") return isVoting ? { icon: "seal", words: copy.memberVote.sealed } : { words: copy.memberVote.notRevealed };
  return vote.values[0] ? { icon: "approve", words: copy.memberVote.approve } : { icon: "reject", words: copy.memberVote.reject };
}

/** Which count the bar shows: who voted while voting is open, then the approvals. */
function Count({ label, value, filled, total }: { label: string; value: string; filled: number; total: number }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span className="text-label text-text-2">{label}</span>{" "}
        <span className="text-body font-medium text-text-1 tabular">{value}</span>
      </p>
      <Segments filled={filled} total={total} />
    </div>
  );
}

/** The counts of the proposal, and what each current member did. A sealed vote never shows a choice. */
export function ProposalVotes({
  proposal,
  votes,
  address,
  canVote,
}: {
  proposal: ProposalState;
  votes: MemberVotes[];
  address: string | null;
  /** The vote panel is on the page, and it says who can see what. */
  canVote: boolean;
}) {
  const { commits, approvals, rejections, cancels, threshold, cancel_quorum } = proposal;
  const isVoting = proposal.phase === "Voting";
  const notRevealed = commits - approvals - rejections;
  const showCancels = cancels > 0 || proposal.phase === "Approved";
  // Members who have since been removed. Their votes still count, but the contract has no list of them.
  const otherVotes = commits - votes.filter(({ vote }) => vote).length;
  const otherCancels = cancels - votes.filter(({ votedToCancel }) => votedToCancel).length;

  return (
    <Panel title={copy.votes}>
      <div className="flex flex-col gap-3">
        {isVoting ? (
          <>
            <Count
              label={copy.sealedCount}
              value={otherVotes > 0 ? String(commits) : copy.membersCount(commits, votes.length)}
              filled={commits}
              total={Math.max(commits, votes.length)}
            />
            <p className="text-label font-normal text-text-2">
              {copy.approvalsNeeded(threshold)} {!canVote && copy.sealedNote}
            </p>
          </>
        ) : (
          <Count label={copy.approvals} value={copy.needed(approvals, threshold)} filled={approvals} total={Math.max(approvals, threshold)} />
        )}
        {!isVoting && (rejections > 0 || notRevealed > 0 || showCancels) && (
          <Facts>
            {rejections > 0 && <Fact label={copy.rejections}>{rejections}</Fact>}
            {notRevealed > 0 && <Fact label={copy.notRevealed}>{notRevealed}</Fact>}
            {showCancels && <Fact label={copy.cancelVotes}>{copy.needed(cancels, cancel_quorum)}</Fact>}
          </Facts>
        )}
        <ul className="border-t border-border pt-1">
          {votes.map(({ member, vote, votedToCancel }) => {
            const { icon, words } = voteWords(vote, isVoting);
            return (
              <li key={member} className="flex flex-wrap items-center justify-between gap-x-4">
                <Address value={member} you={member === address} />
                <span className="ml-auto flex flex-col items-end">
                  <span className="flex items-center gap-1.5 text-label text-text-1">
                    {icon && <Icon icon={icon} size={16} className="text-text-2" />}
                    {words}
                  </span>
                  {votedToCancel && <span className="text-caption text-text-2">{copy.memberVote.cancel}</span>}
                </span>
              </li>
            );
          })}
        </ul>
        {otherVotes > 0 && <p className="text-label font-normal text-text-2">{copy.otherVotes(otherVotes)}</p>}
        {otherCancels > 0 && <p className="text-label font-normal text-text-2">{copy.otherCancels(otherCancels)}</p>}
      </div>
    </Panel>
  );
}

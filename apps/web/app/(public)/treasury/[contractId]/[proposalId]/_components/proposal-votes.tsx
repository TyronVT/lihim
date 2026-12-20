import { Card, Icon, Section, type IconName } from "@/components";
import { treasuryCopy } from "@/lib/treasury/copy";
import type { MemberVotes } from "@/lib/treasury/proposals";
import type { ProposalState, Vote } from "@lihim/treasury";
import { Address } from "../../../_components/address";
import { Fact, Facts } from "./facts";

const copy = treasuryCopy.proposal;

function voteWords(vote: Vote | undefined, isVoting: boolean): { icon?: IconName; words: string } {
  if (!vote) return { words: isVoting ? copy.memberVote.noneYet : copy.memberVote.none };
  if (vote.tag === "Committed") return { words: isVoting ? copy.memberVote.sealed : copy.memberVote.notRevealed };
  return vote.values[0] ? { icon: "check", words: copy.memberVote.approve } : { icon: "close", words: copy.memberVote.reject };
}

/** The counts of the proposal, and what each current member did. A sealed vote never shows a choice. */
export function ProposalVotes({ proposal, votes, address }: { proposal: ProposalState; votes: MemberVotes[]; address: string | null }) {
  const { commits, approvals, rejections, cancels, threshold, cancel_quorum } = proposal;
  const isVoting = proposal.phase === "Voting";
  // Members who have since been removed. Their votes still count, but the contract has no list of them.
  const otherVotes = commits - votes.filter(({ vote }) => vote).length;
  const otherCancels = cancels - votes.filter(({ votedToCancel }) => votedToCancel).length;

  return (
    <Section title={copy.votes}>
      <Card className="flex flex-col gap-4">
        <Facts>
          <Fact label={copy.sealedCount}>{otherVotes > 0 ? commits : copy.membersCount(commits, votes.length)}</Fact>
          {!isVoting && (
            <>
              <Fact label={copy.approvals}>{copy.needed(approvals, threshold)}</Fact>
              <Fact label={copy.rejections}>{rejections}</Fact>
              <Fact label={copy.notRevealed}>{commits - approvals - rejections}</Fact>
            </>
          )}
          {(cancels > 0 || proposal.phase === "Approved") && (
            <Fact label={copy.cancelVotes}>{copy.needed(cancels, cancel_quorum)}</Fact>
          )}
        </Facts>
        {isVoting && <p className="text-label text-text-2">{copy.sealedNote}</p>}
        <ul className="border-t border-border pt-2">
          {votes.map(({ member, vote, votedToCancel }) => {
            const { icon, words } = voteWords(vote, isVoting);
            return (
              <li key={member} className="flex flex-wrap items-center justify-between gap-x-4 py-1">
                <Address value={member} you={member === address} />
                <span className="flex flex-col items-end">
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
        {otherVotes > 0 && <p className="text-label text-text-2">{copy.otherVotes(otherVotes)}</p>}
        {otherCancels > 0 && <p className="text-label text-text-2">{copy.otherCancels(otherCancels)}</p>}
      </Card>
    </Section>
  );
}

import type { AccountVotes } from "@/lib/treasury/proposals";
import type { ProposalState } from "@lihim/treasury";

/**
 * The page shows a panel while its action is possible. After the user clicks in a panel, the page
 * keeps it mounted until the user uses another panel or leaves, so a message about a transaction
 * stays when the action is over. Check `proposal` and `votes` before you offer the action again.
 */
export interface ActionPanelProps {
  /** `cancel_quorum` is what the contract needs now: never more than the number of members. */
  proposal: ProposalState;
  /** The connected account's. */
  votes: AccountVotes;
  /** Ledger time in seconds. Changes each second. */
  now: bigint;
  /** Reads the proposal and the treasury again. Call it after each transaction. */
  onDone: () => void;
  /** The memo of this proposal is on the page. */
  memoKnown: boolean;
}

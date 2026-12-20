"use client";

import { useState, type ComponentType } from "react";
import { Panel } from "@/components";
import { cn } from "@/lib/cn";
import { treasuryCopy } from "@/lib/treasury/copy";
import { actionsFor, whyNoAction, type AccountVotes, type ProposalAction } from "@/lib/treasury/proposals";
import { useWallet } from "@/lib/treasury/wallet";
import type { ProposalState } from "@lihim/treasury";
import { WalletButton } from "../../../_components/wallet-button";
import { CancelPanel } from "./actions/cancel-panel";
import { ExecutePanel } from "./actions/execute-panel";
import { RevealPanel } from "./actions/reveal-panel";
import type { ActionPanelProps } from "./actions/types";
import { VotePanel } from "./actions/vote-panel";

const copy = treasuryCopy.proposal;

const PANELS: Record<ProposalAction, ComponentType<ActionPanelProps>> = {
  vote: VotePanel,
  reveal: RevealPanel,
  cancel: CancelPanel,
  execute: ExecutePanel,
};

export interface ActionAreaProps extends ActionPanelProps {
  isMember: boolean;
  /** The step ended and the new state is not read yet, so nothing new is offered. */
  stepEnded: boolean;
}

/** What the connected account can do now, or why it can do nothing. */
export function ActionArea({ isMember, stepEnded, ...panel }: ActionAreaProps) {
  const { signer } = useWallet();
  const [used, setUsed] = useState<ProposalAction | null>(null);
  const { proposal, votes, now } = panel;
  const actions = stepEnded ? [] : actionsFor(proposal, signer && { isMember, votes }, now);
  // The vote panel also has the backup of a sealed vote, for a member who comes back.
  const sealed = signer !== null && isMember && !stepEnded && proposal.phase === "Voting" && votes.vote !== undefined;
  const shown: ProposalAction[] = sealed ? ["vote"] : used && !actions.includes(used) ? [used, ...actions] : actions;

  if (FINAL.includes(proposal.phase) && shown.length === 0) return null; // the last step says what happened

  // With only one thing to do, the panel has its name.
  const only = shown.length === 1 ? actions[0] : undefined;
  return (
    <Panel title={only === "vote" || only === "reveal" ? copy.actionLabels[only] : copy.action}>
      {shown.map((action) => {
        const Action = PANELS[action];
        return (
          <div key={action} onClickCapture={() => setUsed(action)} className="border-border not-first:mt-5 not-first:border-t not-first:pt-5 empty:hidden">
            <Action {...panel} />
          </div>
        );
      })}
      {shown.length === 0 && <NoAction phase={proposal.phase} isMember={isMember} votes={votes} stepEnded={stepEnded} />}
    </Panel>
  );
}

const FINAL: readonly ProposalState["phase"][] = ["Executed", "Rejected", "Cancelled", "Expired"];

const NO_WALLET = {
  loading: copy.noAction.walletLoading,
  missing: copy.noAction.walletMissing,
  disconnected: copy.noAction.walletDisconnected,
  "wrong-network": copy.noAction.walletNetwork,
} as const;

function NoAction({
  phase,
  isMember,
  votes,
  stepEnded,
}: {
  phase: ProposalState["phase"];
  isMember: boolean;
  votes: AccountVotes;
  stepEnded: boolean;
}) {
  const { status } = useWallet();
  let reason: string;
  if (stepEnded) reason = copy.stepEnded;
  else if (status !== "connected") reason = NO_WALLET[status];
  else reason = copy.noAction[whyNoAction(phase, { isMember, votes })];

  return (
    <div className="flex flex-col gap-3">
      {/* The reason can have three more lines when the wallet is found or not. Their place is kept. */}
      <p className={cn("text-body text-text-2", status === "loading" && "min-h-[5lh] lg:min-h-[4lh]")}>{reason}</p>
      {reason === copy.noAction.walletDisconnected && <WalletButton />}
    </div>
  );
}

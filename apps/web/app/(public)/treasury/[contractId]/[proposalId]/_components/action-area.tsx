"use client";

import { useState, type ComponentType } from "react";
import { Card, Section } from "@/components";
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

  return (
    <Section title={copy.action}>
      {shown.map((action) => {
        const Panel = PANELS[action];
        return (
          <div key={action} onClickCapture={() => setUsed(action)}>
            <Panel {...panel} />
          </div>
        );
      })}
      {actions.length === 0 && !sealed && <NoAction phase={proposal.phase} isMember={isMember} votes={votes} stepEnded={stepEnded} />}
    </Section>
  );
}

const FINAL = {
  Executed: copy.noAction.final,
  Rejected: copy.noAction.rejected,
  Cancelled: copy.noAction.cancelled,
  Expired: copy.noAction.expired,
} as const;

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
  if (phase in FINAL) reason = FINAL[phase as keyof typeof FINAL];
  else if (stepEnded) reason = copy.stepEnded;
  else if (status !== "connected") reason = NO_WALLET[status];
  else reason = copy.noAction[whyNoAction(phase, { isMember, votes })];

  return (
    <Card className="flex flex-col gap-3">
      <p className="text-body text-text-2">{reason}</p>
      {reason === copy.noAction.walletDisconnected && <WalletButton />}
    </Card>
  );
}

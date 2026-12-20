"use client";

import { useRef, useState } from "react";
import { send } from "@lihim/treasury";
import { Button } from "@/components";
import { openTreasury } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import { describeProposal } from "@/lib/treasury/describe";
import { useTreasury } from "@/lib/treasury/treasury-context";
import { useTx, type TxState } from "@/lib/treasury/use-tx";
import { useWallet } from "@/lib/treasury/wallet";
import { Point } from "../../../../_components/point";
import { TxConfirm } from "../../../../_components/tx-confirm";
import { TxNotice } from "../../../../_components/tx-notice";
import type { ActionPanelProps } from "./types";

const t = treasuryCopy.cancel;
const { proposal: page, tx: txCopy } = treasuryCopy;

export function CancelPanel({ proposal, votes, now, onDone }: ActionPanelProps) {
  const { contractId, token } = useTreasury();
  const { address } = useWallet();
  const { id, phase, cancels, cancel_quorum } = proposal;
  const again = () => {
    onDone();
    setTimeout(onDone, 5_000); // the first read can reach an RPC node that is a ledger behind
  };
  const tx = useTx(`cancel:${contractId}:${id}:${address}`, again);
  const { state } = tx;
  const panel = useRef<HTMLDivElement>(null);
  const [asking, setAsking] = useState(false);

  const left = phase === "Approved" ? proposal.executable_from! - now : 0n;
  const offered = left > 0n && !votes.votedToCancel && state.status !== "done";
  const open = asking && offered;

  const vote = async () => {
    const result = await tx.run(async (signer) =>
      send(await openTreasury(contractId, signer).cancel({ member: signer.address, proposal_id: id })),
    );
    again();
    return result;
  };

  return (
    <div ref={panel} tabIndex={-1} className="flex flex-col gap-4 outline-none">
      {offered && (
        <>
          <p className="text-body text-text-2">{t.explain}</p>
          <Button
            variant="destructive"
            icon="cancelVote"
            onClick={() => setAsking(true)}
            disabled={state.status === "checking"}
            loading={state.status === "pending"}
            loadingLabel={txCopy.pendingLabel}
          >
            {page.actionLabels.cancel}
          </Button>
        </>
      )}
      <TxConfirm
        open={open}
        onOpenChange={setAsking}
        tx={tx}
        title={t.confirmTitle(id)}
        body={cancel_quorum - cancels === 1 ? `${t.confirmBody} ${t.confirmLast}` : t.confirmBody}
        summary={[
          { label: t.what, value: describeProposal(proposal, token.code) },
          { label: page.cancelVotes, value: page.needed(cancels, cancel_quorum) },
        ]}
        confirmLabel={page.actionLabels.cancel}
        confirmIcon="cancelVote"
        cancelLabel={t.goBack}
        destructive
        onConfirm={vote}
        onClosed={() => panel.current?.focus({ preventScroll: true })}
      />
      {!open && <Result state={state} proposal={proposal} votes={votes} now={now} />}
    </div>
  );
}

/** Says what is true of the proposal now, because it can end while a cancel vote is on its way. */
function Result({ state, proposal, votes, now }: { state: TxState } & Pick<ActionPanelProps, "proposal" | "votes" | "now">) {
  const cancelled = proposal.phase === "Cancelled";
  if (state.status !== "failed") return <TxNotice state={state} done={cancelled ? t.cancelled : t.recorded} />;
  if (votes.votedToCancel) return <Point role="status" tone="success" title={cancelled ? t.cancelled : t.recorded} />;
  if (cancelled) {
    return (
      <Point role="status" title={t.cancelled}>
        {t.byOthers}
      </Point>
    );
  }
  // `Approved` can be an old read, so the clock also counts.
  const over = proposal.phase !== "Approved" || now >= proposal.executable_from!;
  const message = state.failedOnChain ? `${t.delayEnded} ${txCopy.feePaid}` : t.delayEnded;
  return <TxNotice state={over && !state.uncertain ? { ...state, message } : state} />;
}

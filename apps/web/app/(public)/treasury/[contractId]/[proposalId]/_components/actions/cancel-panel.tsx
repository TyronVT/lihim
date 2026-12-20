"use client";

import { useRef } from "react";
import { send } from "@lihim/treasury";
import { Button, Card, ConfirmSheet, Notice } from "@/components";
import { openTreasury } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import { formatDuration } from "@/lib/treasury/time";
import { useTreasury } from "@/lib/treasury/treasury-context";
import { useTx, type TxState } from "@/lib/treasury/use-tx";
import { TxNotice } from "../../../../_components/tx-notice";
import { Fact, Facts } from "../facts";
import type { ActionPanelProps } from "./types";

const t = treasuryCopy.cancel;
const { proposal: page, tx: txCopy } = treasuryCopy;

export function CancelPanel({ proposal, votes, now, onDone }: ActionPanelProps) {
  const { contractId } = useTreasury();
  const tx = useTx();
  const panel = useRef<HTMLDivElement>(null);
  const { id, phase, cancels, cancel_quorum } = proposal;

  const left = phase === "Approved" ? proposal.executable_from! - now : 0n;
  const done = tx.state.status === "done";
  const offered = left > 0n && !votes.votedToCancel && !done;

  const vote = async () => {
    await tx.run(async (signer) =>
      send(await openTreasury(contractId, signer).cancel({ member: signer.address, proposal_id: id })),
    );
    panel.current?.focus({ preventScroll: true }); // the button that had it was disabled, and can be gone
    onDone();
    setTimeout(onDone, 5_000); // the first read can reach an RPC node that is a ledger behind
  };

  return (
    <div ref={panel} tabIndex={-1} className="flex flex-col gap-3 outline-none">
      {offered && (
        <Card className="flex flex-col gap-4">
          <p className="text-body text-text-2">{t.explain}</p>
          <Facts>
            <Fact label={page.cancelVotes}>{page.needed(cancels, cancel_quorum)}</Fact>
            <Fact label={t.timeLeft}>{formatDuration(left, 2)}</Fact>
          </Facts>
          <ConfirmSheet
            trigger={
              <Button variant="destructive" loading={tx.state.status === "pending"} loadingLabel={txCopy.pendingLabel}>
                {page.actionLabels.cancel}
              </Button>
            }
            title={t.confirmTitle}
            body={cancel_quorum - cancels === 1 ? `${t.confirmBody} ${t.confirmLast}` : t.confirmBody}
            confirmLabel={page.actionLabels.cancel}
            cancelLabel={t.goBack}
            destructive
            onConfirm={() => void vote()}
          />
        </Card>
      )}
      <Result state={tx.state} proposal={proposal} votes={votes} now={now} />
    </div>
  );
}

/** Says what is true of the proposal now, because it can end while a cancel vote is on its way. */
function Result({ state, proposal, votes, now }: { state: TxState } & Omit<ActionPanelProps, "onDone">) {
  const cancelled = proposal.phase === "Cancelled";
  if (state.status !== "failed") return <TxNotice state={state} done={cancelled ? t.cancelled : t.recorded} />;
  if (votes.votedToCancel) return <Notice tone="success" title={cancelled ? t.cancelled : t.recorded} />;
  if (cancelled) return <Notice title={t.cancelled}>{t.byOthers}</Notice>;
  // `Approved` can be an old read, so the clock also counts.
  const over = proposal.phase !== "Approved" || now >= proposal.executable_from!;
  const message = state.failedOnChain ? `${t.delayEnded} ${txCopy.feePaid}` : t.delayEnded;
  return <TxNotice state={over && !state.uncertain ? { ...state, message } : state} />;
}

"use client";

import { useRef, useState } from "react";
import { commitVote, type SealedVote } from "@lihim/treasury";
import { Button, Card, Notice, OptionGroup } from "@/components";
import { useQuery } from "@/lib/data/hooks";
import { openTreasury } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import { useTreasury } from "@/lib/treasury/treasury-context";
import { useTx } from "@/lib/treasury/use-tx";
import { downloadBackup } from "@/lib/treasury/vote-backup";
import { VoteNotSavedError, commitmentOf, findSavedVote, voteStore } from "@/lib/treasury/vote-store";
import { useWallet } from "@/lib/treasury/wallet";
import { TxNotice } from "../../../../_components/tx-notice";
import { formatDateTime } from "../proposal-steps";
import type { ActionPanelProps } from "./types";

const t = treasuryCopy.vote;
const { proposal: page, tx: txCopy } = treasuryCopy;

const CHOICES = [
  { value: 1, label: page.memberVote.approve },
  { value: 0, label: page.memberVote.reject },
];

/** Seals a vote. While it is sealed, says when to come back and gives the backup file. */
export function VotePanel({ proposal, votes, now, onDone }: ActionPanelProps) {
  const { contractId } = useTreasury();
  const { address, signer } = useWallet();
  const { state, run } = useTx();
  const panel = useRef<HTMLDivElement>(null);
  const [choice, setChoice] = useState<number | null>(null);
  const [sent, setSent] = useState<SealedVote | null>(null);

  const done = state.status === "done";
  const pending = state.status === "pending";
  const commitment = commitmentOf(votes.vote);
  const voting = now < proposal.voting_ends;

  const seal = async () => {
    await run((signer) =>
      commitVote(
        openTreasury(contractId, signer),
        {
          ...voteStore,
          add: async (vote) => {
            await voteStore.add(vote);
            setSent(vote);
          },
        },
        { member: signer.address, proposalId: proposal.id, approve: choice === 1 },
      ),
    );
    panel.current?.focus({ preventScroll: true }); // the button that had it was disabled, and can be gone
    onDone();
    setTimeout(onDone, 5_000); // the first read can reach an RPC node that is a ledger behind
  };

  const comeBack = t.comeBack(formatDateTime(proposal.voting_ends), formatDateTime(proposal.reveal_ends));

  let content;
  if (done || votes.vote) {
    // After voting ends, the page offers the reveal.
    content = voting && (
      <>
        {done ? <TxNotice state={state} done={t.sealed} /> : <Notice tone="success" title={t.sealed} />}
        <Card className="flex flex-col gap-4">
          <p className="text-body text-text-1">{comeBack}</p>
          <Backup
            sent={done ? sent : null}
            commitment={commitment}
            find={async (sealed) => findSavedVote({ contractId, proposalId: proposal.id, member: address! }, sealed)}
          />
        </Card>
      </>
    );
  } else {
    const notSaved = state.status === "failed" && state.error instanceof VoteNotSavedError;
    content = (
      <>
        {voting && (
          <Card className="flex flex-col gap-4">
            <h3 className="text-heading text-text-1">{page.actionLabels.vote}</h3>
            <OptionGroup label={t.choice} options={CHOICES} value={choice} onSelect={setChoice} disabled={pending} />
            <ul className="flex list-disc flex-col gap-2 pl-5 text-body text-text-2">
              {[...t.before, comeBack].map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <Button onClick={() => void seal()} disabled={choice === null || !signer} loading={pending} loadingLabel={txCopy.pendingLabel}>
              {choice === null ? t.seal : choice === 1 ? t.sealAs.approve : t.sealAs.reject}
            </Button>
          </Card>
        )}
        <TxNotice state={notSaved ? { ...state, message: t.notSaved } : state} />
        {state.status === "failed" && state.uncertain && <p className="text-body text-text-1">{t.uncertain}</p>}
      </>
    );
  }

  return (
    <div ref={panel} tabIndex={-1} className="flex flex-col gap-3 outline-none">
      {content}
    </div>
  );
}

function Backup({
  sent,
  commitment,
  find,
}: {
  /** The vote that this page just sealed. */
  sent: SealedVote | null;
  commitment: string | null;
  find: (commitment: string) => Promise<SealedVote | null>;
}) {
  const saved = useQuery(async () => (commitment ? find(commitment) : null), [commitment]);
  const vote = sent ?? saved.data;
  const { title, body, warning, download, lostTitle, lost } = t.backup;
  if (vote) {
    return (
      <>
        <div className="flex flex-col gap-1">
          <h3 className="text-heading text-text-1">{title}</h3>
          <p className="text-body text-text-2">
            {body} {warning}
          </p>
        </div>
        <Button variant="secondary" onClick={() => downloadBackup(vote)}>
          {download}
        </Button>
      </>
    );
  }
  if (saved.status === "loading" || !commitment) return null;
  return (
    <Notice tone="warning" title={saved.status === "error" ? treasuryCopy.reveal.readFailedTitle : lostTitle}>
      {lost}
    </Notice>
  );
}

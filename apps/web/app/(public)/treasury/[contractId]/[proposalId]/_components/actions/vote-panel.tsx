"use client";

import { useRef, useState } from "react";
import { commitVote, type SealedVote } from "@lihim/treasury";
import { Button, ChoiceCards, Icon, type IconName } from "@/components";
import { useQuery } from "@/lib/data/hooks";
import { openTreasury } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import { useTreasury } from "@/lib/treasury/treasury-context";
import { useTx } from "@/lib/treasury/use-tx";
import { downloadBackup } from "@/lib/treasury/vote-backup";
import { VoteNotSavedError, commitmentOf, findSavedVote, voteStore } from "@/lib/treasury/vote-store";
import { useWallet } from "@/lib/treasury/wallet";
import { Point } from "../../../../_components/point";
import { TxNotice } from "../../../../_components/tx-notice";
import { MEMO_ID } from "../memo-check";
import { formatDateTime } from "../proposal-steps";
import type { ActionPanelProps } from "./types";

const t = treasuryCopy.vote;
const { proposal: page, tx: txCopy } = treasuryCopy;

type Choice = "approve" | "reject";
const CHOICES: { value: Choice; label: string; icon: IconName }[] = [
  { value: "approve", label: page.memberVote.approve, icon: "approve" },
  { value: "reject", label: page.memberVote.reject, icon: "reject" },
];

/** Seals a vote. While it is sealed, says when to come back and gives the backup file. */
export function VotePanel({ proposal, votes, now, onDone, memoKnown }: ActionPanelProps) {
  const { contractId } = useTreasury();
  const { address, signer } = useWallet();
  const again = () => {
    onDone();
    setTimeout(onDone, 5_000); // the first read can reach an RPC node that is a ledger behind
  };
  const { state, busy, run } = useTx(`vote:${contractId}:${proposal.id}:${address}`, again);
  const panel = useRef<HTMLDivElement>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [asked, setAsked] = useState(false);
  const [sent, setSent] = useState<SealedVote | null>(null);

  const done = state.status === "done";
  const commitment = commitmentOf(votes.vote);
  const voting = now < proposal.voting_ends;

  const seal = async (choice: Choice) => {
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
        { member: signer.address, proposalId: proposal.id, approve: choice === "approve" },
      ),
    );
    panel.current?.focus({ preventScroll: true }); // the button that had it was disabled, and can be gone
    again();
  };

  let content;
  if (done || votes.vote) {
    // After voting ends, the page offers the reveal.
    content = voting && (
      <>
        {done ? <TxNotice state={state} done={t.sealed} /> : <Point tone="success" title={t.sealed} />}
        <p className="text-body text-text-1">{t.comeBack(formatDateTime(proposal.voting_ends), formatDateTime(proposal.reveal_ends))}</p>
        <Backup
          sent={done ? sent : null}
          commitment={commitment}
          find={async (sealed) => findSavedVote({ contractId, proposalId: proposal.id, member: address! }, sealed)}
        />
      </>
    );
  } else {
    const notSaved = state.status === "failed" && state.error instanceof VoteNotSavedError;
    const missing = asked && choice === null;
    content = (
      <>
        {voting && (
          <>
            {!memoKnown && (
              <p className="-mt-3 -mb-2 flex flex-wrap items-center gap-x-2 text-label font-normal text-text-2">
                {page.memo.unseen}
                <a href={`#${MEMO_ID}`} onClick={goToMemo} className="inline-flex min-h-11 items-center gap-1 text-text-1 underline underline-offset-4 pressable-row">
                  {page.memo.unseenLink}
                  <Icon icon="chevronDown" size={16} />
                </a>
              </p>
            )}
            <ChoiceCards label={t.choice} options={CHOICES} value={choice} onValueChange={setChoice} disabled={busy} />
            <div className="flex flex-col gap-2">
              <Button
                icon="seal"
                onClick={() => (choice ? void seal(choice) : setAsked(true))}
                aria-disabled={choice === null || undefined}
                aria-describedby={choice === null ? "vote-choose" : undefined}
                disabled={!signer || state.status === "checking"}
                loading={state.status === "pending"}
                loadingLabel={txCopy.pendingLabel}
              >
                {choice ? t.sealAs[choice] : t.seal}
              </Button>
              {/* Always there, so that nothing below it moves after the choice. */}
              <p id="vote-choose" role="status" className={missing ? "text-label text-danger" : "text-label font-normal text-text-2"}>
                {choice ? txCopy.before : t.chooseFirst}
              </p>
            </div>
          </>
        )}
        <TxNotice state={notSaved ? { ...state, message: t.notSaved } : state} />
        {voting && (
          <ul className="flex list-disc flex-col gap-1 pl-4 text-label font-normal text-text-2 marker:text-text-3">
            {t.before.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
      </>
    );
  }

  return (
    content && (
      <div ref={panel} tabIndex={-1} className="flex flex-col gap-4 outline-none">
        {content}
      </div>
    )
  );
}

/** Not with the address of the page: the fragment there is the memo itself. */
function goToMemo(event: { preventDefault: () => void }) {
  event.preventDefault();
  const memo = document.getElementById(MEMO_ID);
  memo?.scrollIntoView({ block: "center" });
  memo?.focus({ preventScroll: true });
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
      <div className="flex flex-col gap-3 border-t border-border pt-4">
        <Point tone="warning" title={title}>
          {body} {warning}
        </Point>
        <Button variant="secondary" icon="download" onClick={() => downloadBackup(vote)}>
          {download}
        </Button>
      </div>
    );
  }
  if (saved.status === "loading" || !commitment) return null;
  return (
    <div className="border-t border-border pt-4">
      <Point tone="warning" title={saved.status === "error" ? treasuryCopy.reveal.readFailedTitle : lostTitle}>
        {lost}
      </Point>
    </div>
  );
}

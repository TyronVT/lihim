"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { revealVote, type SealedVote, type VoteKey } from "@lihim/treasury";
import { Button, Icon, Skeleton } from "@/components";
import { useQuery } from "@/lib/data/hooks";
import { openTreasury } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import { useTreasury } from "@/lib/treasury/treasury-context";
import { useTx } from "@/lib/treasury/use-tx";
import { BackupError, readBackup } from "@/lib/treasury/vote-backup";
import { commitmentOf, findSavedVote, voteStore } from "@/lib/treasury/vote-store";
import { useWallet } from "@/lib/treasury/wallet";
import { Point } from "../../../../_components/point";
import { TxNotice } from "../../../../_components/tx-notice";
import { Fact, Facts } from "../facts";
import { formatDateTime } from "../proposal-steps";
import type { ActionPanelProps } from "./types";

const t = treasuryCopy.reveal;
const { proposal: page, tx: txCopy } = treasuryCopy;

/** Opens the sealed vote with the secret from this browser, or from a backup file. */
export function RevealPanel({ proposal, votes, now, onDone }: ActionPanelProps) {
  const { contractId } = useTreasury();
  const { address, signer } = useWallet();
  const again = () => {
    onDone();
    setTimeout(onDone, 5_000); // the first read can reach an RPC node that is a ledger behind
  };
  const { state, run } = useTx(`reveal:${contractId}:${proposal.id}:${address}`, again);
  const panel = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState<SealedVote | null>(null);

  const key: VoteKey = { contractId, proposalId: proposal.id, member: address! };
  const commitment = commitmentOf(votes.vote);
  const saved = useQuery(async () => (commitment ? findSavedVote(key, commitment) : null), [commitment]);
  const vote = loaded ?? saved.data;

  const reveal = async (vote: SealedVote) => {
    await run((signer) =>
      revealVote(
        openTreasury(contractId, signer),
        // A vote from a backup file is not in the browser's store, and does not have to be.
        { ...voteStore, list: async () => [vote] },
        { member: signer.address, proposalId: proposal.id },
      ),
    );
    panel.current?.focus({ preventScroll: true }); // the button that had it was disabled, and can be gone
    again();
  };

  const onLoad = (vote: SealedVote) => {
    setLoaded(vote);
    panel.current?.focus({ preventScroll: true }); // the button that had it goes away
  };

  const done = state.status === "done";
  const offered = commitment !== null && !done && now < proposal.reveal_ends;

  return (
    <div ref={panel} tabIndex={-1} className="flex flex-col gap-4 outline-none">
      {offered && (
        <>
          <p className="text-body text-text-1">
            {proposal.phase === "Revealing"
              ? t.until(formatDateTime(proposal.reveal_ends))
              : t.decided(formatDateTime(proposal.reveal_ends))}
          </p>
          {vote ? (
            <>
              <div role="status" className="flex flex-col gap-1">
                {loaded && <p className="text-label font-normal text-text-2">{t.loaded}</p>}
                <Facts>
                  <Fact label={t.saved}>
                    <strong className="inline-flex items-center gap-1.5 font-semibold">
                      <Icon icon={vote.approve ? "approve" : "reject"} size={16} className="text-text-2" />
                      {vote.approve ? page.memberVote.approve : page.memberVote.reject}
                    </strong>
                  </Fact>
                </Facts>
                <p className="text-label font-normal text-text-2">{t.savedNote}</p>
              </div>
              <Button
                // When the result is decided, another action can be the main one.
                variant={proposal.phase === "Revealing" ? "primary" : "secondary"}
                icon="reveal"
                onClick={() => void reveal(vote)}
                disabled={!signer || state.status === "checking"}
                loading={state.status === "pending"}
                loadingLabel={txCopy.pendingLabel}
              >
                {t.submit}
              </Button>
              <p className="text-label font-normal text-text-2">{t.before}</p>
            </>
          ) : saved.status === "loading" ? (
            <Skeleton className="h-12" />
          ) : (
            <>
              <Point tone="warning" title={saved.status === "error" ? t.readFailedTitle : t.lostTitle}>
                {t.lost}
              </Point>
              <LoadBackup expected={{ ...key, commitment }} onLoad={onLoad} />
            </>
          )}
        </>
      )}
      {(done || votes.vote?.tag !== "Revealed") && (
        <TxNotice
          state={state}
          done={proposal.phase === "Approved" ? t.doneApproved(formatDateTime(proposal.executable_from!)) : t.done}
        />
      )}
    </div>
  );
}

function LoadBackup({ expected, onLoad }: { expected: VoteKey & { commitment: string }; onLoad: (vote: SealedVote) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [refused, setRefused] = useState<BackupError["reason"] | null>(null);

  const load = async ({ target }: ChangeEvent<HTMLInputElement>) => {
    const file = target.files?.[0];
    if (!file) return;
    setRefused(null);
    try {
      onLoad(await readBackup(file, expected));
    } catch (error) {
      setRefused(error instanceof BackupError ? error.reason : "invalid");
    } finally {
      target.value = ""; // so that the same file can be chosen again
    }
  };

  return (
    <>
      {refused && <Point role="alert" tone="danger" title={t.refused[refused]} />}
      <input ref={input} type="file" accept=".json,application/json" hidden onChange={(event) => void load(event)} />
      <Button variant="secondary" icon="upload" onClick={() => input.current?.click()}>
        {t.load}
      </Button>
    </>
  );
}

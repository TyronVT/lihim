"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button, Card, Notice, Section, Skeleton } from "@/components";
import { copy as shared } from "@/lib/copy";
import { useQuery } from "@/lib/data/hooks";
import { treasuryCopy } from "@/lib/treasury/copy";
import { errorMessage } from "@/lib/treasury/errors";
import { loadMemberVotes, loadProposal, parseProposalId, stepEnds, type MemberVotes } from "@/lib/treasury/proposals";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { formatDuration, useLedgerNow } from "@/lib/treasury/time";
import { useTreasury } from "@/lib/treasury/treasury-context";
import { useWallet } from "@/lib/treasury/wallet";
import { TreasuryError, type ProposalState } from "@lihim/treasury";
import { useReloadOn } from "../../_components/use-reload-on";
import { TreasuryScreen } from "../../../_components/treasury-screen";
import { ActionArea } from "./action-area";
import { Fact, Facts } from "./facts";
import { MemoCheck } from "./memo-check";
import { ProposalContent } from "./proposal-content";
import { ProposalSteps } from "./proposal-steps";
import { ProposalVotes } from "./proposal-votes";

const copy = treasuryCopy.proposal;

const PROPOSAL_NOT_FOUND = 308;

export function ProposalPage({ proposalId }: { proposalId: string }) {
  const id = parseProposalId(proposalId);
  if (id === null) return <NotFound message={copy.invalidId} />;
  return <OneProposal key={proposalId} id={id} />;
}

function NotFound({ message, retry }: { message: string; retry?: () => void }) {
  const { contractId } = useTreasury();
  return (
    <TreasuryScreen title={copy.unknownTitle}>
      <Notice
        tone="danger"
        title={message}
        action={
          <div className="flex flex-col gap-3">
            {retry && (
              <Button variant="secondary" icon="retry" onClick={retry}>
                {shared.common.retry}
              </Button>
            )}
            <Button asChild variant="secondary">
              <Link href={treasuryRoutes.home(contractId)}>{copy.back}</Link>
            </Button>
          </div>
        }
      />
    </TreasuryScreen>
  );
}

interface Loaded {
  proposal: ProposalState;
  votes: MemberVotes[];
  /** The last read failed, so this is what the one before it found. */
  stale: boolean;
}

function OneProposal({ id }: { id: bigint }) {
  const { contractId, status, stale, reload: reloadTreasury } = useTreasury();
  const back = { href: treasuryRoutes.home(contractId), label: copy.back };
  const title = copy.title(String(id));
  const [reading, setReading] = useState(false);
  const last = useRef<Loaded | null>(null);

  const query = useQuery(async (): Promise<Loaded> => {
    try {
      const proposal = await loadProposal(contractId, id);
      last.current = { proposal, votes: await loadMemberVotes(contractId, proposal, status.members), stale: false };
      return last.current;
    } catch (error) {
      // useQuery drops its data on an error. That would also drop the message of a transaction that just succeeded.
      if (last.current) return { ...last.current, stale: true };
      throw error;
    } finally {
      setReading(false);
    }
  }, [contractId, id]);

  const { reload } = query;
  const refresh = useCallback(() => {
    setReading(true);
    reload();
    reloadTreasury();
  }, [reload, reloadTreasury]);

  // The treasury was read when the first of its pages opened. This page compares it with the proposal.
  useEffect(() => reloadTreasury(), [reloadTreasury]);
  useReloadOn(status.members.join(), reload);

  if (query.status === "loading") {
    return (
      <TreasuryScreen title={title} back={back}>
        <p role="status" className="sr-only">
          {shared.common.loading}
        </p>
        <Skeleton className="h-36" />
        <Skeleton className="h-48" />
      </TreasuryScreen>
    );
  }
  if (query.status === "error") {
    if (query.error instanceof TreasuryError && query.error.code === PROPOSAL_NOT_FOUND) {
      // It can also be a new one that this RPC node does not have yet.
      return <NotFound message={errorMessage(query.error)} retry={reload} />;
    }
    return (
      <TreasuryScreen title={title} back={back}>
        <Notice
          tone="danger"
          title={copy.failedTitle}
          action={
            <Button variant="secondary" icon="retry" onClick={reload}>
              {shared.common.retry}
            </Button>
          }
        >
          {errorMessage(query.error)}
        </Notice>
      </TreasuryScreen>
    );
  }

  const { kind } = query.data.proposal;
  return (
    <TreasuryScreen title={title} description={kind.tag === "Payment" ? copy.payment : copy.settingsChange} back={back}>
      {(stale || query.data.stale) && (
        <Notice tone="warning" title={copy.staleTitle}>
          {copy.stale}
        </Notice>
      )}
      <ProposalBody {...query.data} refresh={refresh} />
      <Button variant="secondary" icon="retry" loading={reading} loadingLabel={copy.refreshing} onClick={refresh}>
        {copy.refresh}
      </Button>
    </TreasuryScreen>
  );
}

function ProposalBody({
  proposal,
  votes,
  refresh,
}: Loaded & {
  /** Reads the proposal and the treasury again. */
  refresh: () => void;
}) {
  const { contractId, status } = useTreasury();
  const { address } = useWallet();
  const now = useLedgerNow();
  const ends = stepEnds(proposal);
  const stepEnded = ends !== null && now !== null && now >= ends;
  useProgress(contractId, proposal, stepEnded, refresh);

  // With fewer members than the quorum, the contract needs only all of them.
  const effective = { ...proposal, cancel_quorum: Math.min(proposal.cancel_quorum, status.members.length) };
  const own = votes.find(({ member }) => member === address);

  return (
    <>
      <ProposalContent proposal={proposal} address={address} />
      <ProposalSteps proposal={proposal} now={now} />
      {now === null ? (
        <Section title={copy.action}>
          <Skeleton className="h-12" />
        </Section>
      ) : (
        // Takes the focus when the wallet connects, because ActionArea then starts again.
        <div tabIndex={-1} className="outline-none">
          <ActionArea
            key={address}
            proposal={effective}
            votes={own ?? { vote: undefined, votedToCancel: false }}
            now={now}
            onDone={refresh}
            isMember={address !== null && status.members.includes(address)}
            stepEnded={stepEnded}
          />
        </div>
      )}
      <MemoCheck hash={proposal.memo_hash} />
      <ProposalVotes proposal={effective} votes={votes} address={address} />
      <Rules proposal={proposal} memberCount={status.members.length} />
    </>
  );
}

const progressOf = (p: ProposalState) => [p.phase, p.commits, p.approvals, p.rejections, p.cancels].join();

/**
 * Follows the proposal while it is open. When a step ends, reads it until a ledger closes that moves
 * it on. Before that, reads it now and then: another member's reveal can end the step early.
 */
function useProgress(contractId: string, proposal: ProposalState, stepEnded: boolean, refresh: () => void) {
  const { id } = proposal;
  const open = stepEnds(proposal) !== null;
  const progress = progressOf(proposal);
  useEffect(() => {
    if (!open) return;
    let stopped = false;
    let wait = stepEnded ? 3_000 : 30_000;
    let timer = setTimeout(read, wait);
    async function read() {
      const next = document.hidden ? null : await loadProposal(contractId, id).catch(() => null);
      if (stopped) return;
      if (next && progressOf(next) !== progress) refresh();
      // Goes on until the new state is on screen, because `refresh` can fail or ask an RPC node that is behind.
      wait = Math.min(wait * 2, 60_000);
      timer = setTimeout(read, wait);
    }
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [contractId, id, open, progress, stepEnded, refresh]);
}

/** The proposal keeps its own rules, so these are not the treasury's settings of today. */
function Rules({ proposal, memberCount }: { proposal: ProposalState; memberCount: number }) {
  const canCancel = proposal.phase === "Voting" || proposal.phase === "Revealing" || proposal.phase === "Approved";
  return (
    <Section title={copy.rules}>
      <Card className="flex flex-col gap-4">
        <Facts>
          <Fact label={copy.threshold}>{proposal.threshold}</Fact>
          <Fact label={copy.cancelQuorum}>{proposal.cancel_quorum}</Fact>
          <Fact label={copy.delay}>{formatDuration(proposal.execution_delay)}</Fact>
          <Fact label={proposal.kind.tag === "Payment" ? copy.expiry : copy.expiryChange}>{formatDuration(proposal.expiry)}</Fact>
        </Facts>
        {canCancel && proposal.cancel_quorum > memberCount && (
          <p className="text-label text-text-1">{copy.fewerMembers(proposal.cancel_quorum, memberCount)}</p>
        )}
        <p className="text-label text-text-2">{copy.rulesNote}</p>
      </Card>
    </Section>
  );
}

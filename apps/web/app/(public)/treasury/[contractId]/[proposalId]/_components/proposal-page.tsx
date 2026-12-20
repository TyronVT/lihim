"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Notice, Panel, Skeleton } from "@/components";
import { useQuery } from "@/lib/data/hooks";
import { SKELETON_NOW } from "@/lib/skeleton-now";
import { treasuryCopy } from "@/lib/treasury/copy";
import { errorMessage } from "@/lib/treasury/errors";
import { loadMemberVotes, loadProposal, parseProposalId, stepEnds, type MemberVotes } from "@/lib/treasury/proposals";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { formatDuration, useLedgerNow } from "@/lib/treasury/time";
import { useTreasury } from "@/lib/treasury/treasury-context";
import { useWallet } from "@/lib/treasury/wallet";
import { TreasuryError, type ProposalState } from "@lihim/treasury";
import { useReloadOn } from "../../_components/use-reload-on";
import { LoadFailed } from "../../../_components/load-failed";
import { RefreshButton } from "../../../_components/refresh-button";
import { TreasuryScreen } from "../../../_components/treasury-screen";
import { ActionArea } from "./action-area";
import { Fact, Facts } from "./facts";
import { MemoCheck } from "./memo-check";
import { ProposalContent } from "./proposal-content";
import { ProposalLayout, ProposalLoading } from "./proposal-layout";
import { ProposalSteps } from "./proposal-steps";
import { ProposalVotes } from "./proposal-votes";
import { useMemoCheck } from "./use-memo-check";

const copy = treasuryCopy.proposal;

const PROPOSAL_NOT_FOUND = 308;

export function ProposalPage({ proposalId }: { proposalId: string }) {
  const id = parseProposalId(proposalId);
  if (id === null) return <NotFound message={copy.invalidId} />;
  return <OneProposal key={proposalId} id={id} />;
}

function NotFound({ message, retry }: { message: string; retry?: () => void }) {
  const { contractId } = useTreasury();
  const home = { href: treasuryRoutes.home(contractId), label: copy.back };
  return <LoadFailed title={copy.unknownTitle} back={home} heading={message} leave={{ ...home, icon: "treasury" }} retry={retry} />;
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
  const now = useLedgerNow(); // here, so that it is read at the same time as the proposal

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

  if (query.status === "loading") return <ProposalLoading contractId={contractId} title={title} />;
  if (query.status === "error") {
    if (query.error instanceof TreasuryError && query.error.code === PROPOSAL_NOT_FOUND) {
      // It can also be a new one that this RPC node does not have yet.
      return <NotFound message={errorMessage(query.error)} retry={reload} />;
    }
    return (
      <LoadFailed title={title} back={back} heading={copy.failedTitle} retry={reload}>
        {errorMessage(query.error)}
      </LoadFailed>
    );
  }

  const { kind } = query.data.proposal;
  return (
    <TreasuryScreen
      title={title}
      description={kind.tag === "Payment" ? copy.payment : copy.settingsChange}
      back={back}
      action={<RefreshButton onClick={refresh} loading={reading} />}
      width="full"
    >
      {(stale || query.data.stale) && (
        <Notice tone="warning" title={copy.staleTitle}>
          {copy.stale}
        </Notice>
      )}
      <ProposalBody {...query.data} now={now} refresh={refresh} />
    </TreasuryScreen>
  );
}

function ProposalBody({
  proposal,
  votes,
  now,
  refresh,
}: Loaded & {
  now: bigint | null;
  /** Reads the proposal and the treasury again. */
  refresh: () => void;
}) {
  const { contractId, status } = useTreasury();
  const { address, signer } = useWallet();
  const memo = useMemoCheck(proposal.memo_hash);
  const ends = stepEnds(proposal);
  const stepEnded = ends !== null && now !== null && now >= ends;
  useProgress(contractId, proposal, stepEnded, refresh);

  // With fewer members than the quorum, the contract needs only all of them.
  const effective = { ...proposal, cancel_quorum: Math.min(proposal.cancel_quorum, status.members.length) };
  const isMember = address !== null && status.members.includes(address);
  const own = votes.find(({ member }) => member === address);

  return (
    <ProposalLayout
      content={<ProposalContent proposal={proposal} address={address} />}
      action={
        now === null ? (
          // Nothing comes here when the proposal is closed.
          ends !== null && (
            <div className={SKELETON_NOW}>
              <Skeleton className="h-56" />
            </div>
          )
        ) : (
          // Takes the focus when the wallet connects, because ActionArea then starts again.
          <div tabIndex={-1} className="outline-none empty:hidden">
            <ActionArea
              key={address}
              proposal={effective}
              votes={own ?? { vote: undefined, votedToCancel: false }}
              now={now}
              onDone={refresh}
              memoKnown={memo.known !== null}
              isMember={isMember}
              stepEnded={stepEnded}
            />
          </div>
        )
      }
      steps={
        // The action says the same to who can act.
        <ProposalSteps proposal={proposal} now={now} explain={ends === null || signer === null || !(isMember || proposal.phase === "Executable")} />
      }
      votes={<ProposalVotes proposal={effective} votes={votes} address={address} canVote={signer !== null && own !== undefined && !own.vote} />}
      rest={
        <>
          <MemoCheck memo={memo} />
          <Rules proposal={proposal} memberCount={status.members.length} />
        </>
      }
    />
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

/**
 * The proposal keeps its own rules, so these are not the treasury's settings of today. The votes
 * say the number of approvals, and in the delay also the number of cancel votes.
 */
function Rules({ proposal, memberCount }: { proposal: ProposalState; memberCount: number }) {
  const canCancel = proposal.phase === "Voting" || proposal.phase === "Revealing" || proposal.phase === "Approved";
  const showQuorum = proposal.phase === "Voting" || proposal.phase === "Revealing";
  return (
    <Panel title={copy.rules}>
      <div className="flex flex-col gap-3">
        <Facts>
          {showQuorum && <Fact label={copy.cancelQuorum}>{proposal.cancel_quorum}</Fact>}
          <Fact label={copy.delay}>{formatDuration(proposal.execution_delay)}</Fact>
          <Fact label={proposal.kind.tag === "Payment" ? copy.expiry : copy.expiryChange}>{formatDuration(proposal.expiry)}</Fact>
        </Facts>
        {canCancel && proposal.cancel_quorum > memberCount && (
          <p className="text-label text-text-1">{copy.fewerMembers(proposal.cancel_quorum, memberCount)}</p>
        )}
        <p className="text-label font-normal text-text-2">{copy.rulesNote}</p>
      </div>
    </Panel>
  );
}

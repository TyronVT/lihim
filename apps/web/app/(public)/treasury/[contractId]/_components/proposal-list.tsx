"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { ProposalState } from "@lihim/treasury";
import { Button, EmptyState, Icon, ListRow, Notice, Section, SkeletonList, type IconName } from "@/components";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { treasuryCopy } from "@/lib/treasury/copy";
import { describeProposal } from "@/lib/treasury/describe";
import { errorMessage } from "@/lib/treasury/errors";
import { PROPOSAL_PAGE, loadProposalRows, sortForViewer, type ProposalListItem, type Task, type Viewer } from "@/lib/treasury/proposal-list";
import { stepEnds } from "@/lib/treasury/proposals";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { formatDuration } from "@/lib/treasury/time";
import { useTreasury } from "@/lib/treasury/treasury-context";
import { Meta, MetaMark } from "../../_components/meta";
import { useKeptQuery } from "./use-kept-query";
import { useReloadOn } from "./use-reload-on";
import { useShown } from "./use-shown";
import { useSkeletonClass } from "./use-skeleton-class";

const c = treasuryCopy.home;
const { phases, changePhases } = treasuryCopy.proposal;

/** The proposals of the treasury, in two groups: what waits for the connected account, and the rest. */
export function useProposals(viewer: Viewer | null, now: bigint | null) {
  const { contractId, status } = useTreasury();
  const [limit, setLimit] = useState(PROPOSAL_PAGE);
  const settled = useRef(new Map<bigint, ProposalState>());
  const query = useKeptQuery(
    async () => ({
      viewer: viewer?.address,
      rows: await loadProposalRows(contractId, status.proposalCount, limit, viewer, settled.current),
    }),
    [contractId],
  );
  const { data, reload } = query;
  useReloadOn(status, reload);
  useReloadOn(limit, reload);
  // The rows stay on screen while the votes of another account are read.
  useReloadOn(viewer?.address, reload);

  const rows = data?.rows;
  // The contract works out the next step itself, so read again until its clock has passed the end too.
  const stepOver = now !== null && Boolean(rows?.some(({ proposal }) => proposal && (stepEnds(proposal) ?? now + 1n) <= now));
  useEffect(() => {
    if (!stepOver) return;
    const timer = setTimeout(reload, 5_000);
    return () => clearTimeout(timer);
  }, [stepOver, data, reload]);

  const isOwn = data?.viewer === viewer?.address;
  return {
    ...query,
    ...sortForViewer(rows ?? [], isOwn ? viewer : null, status, now ?? 0n),
    read: rows?.length ?? 0,
    limit,
    setLimit,
    /** The account has nothing to do here. False until this is known. */
    idle: status.proposalCount === 0n || (data !== undefined && isOwn),
  };
}

const TASK_ICON: Record<Task["action"], IconName> = { vote: "seal", reveal: "reveal", execute: "pay", executeChange: "settingsChange" };

/** What waits for the connected account, the most urgent first. The first one is the filled button of the screen. */
export function TaskList({ tasks, now }: { tasks: Task[]; now: bigint | null }) {
  const { contractId, token } = useTreasury();
  const { shown, list, show } = useShown<HTMLUListElement>(3);
  if (tasks.length === 0) return null;
  return (
    <Section title={c.actionsTitle}>
      <ul ref={list} className="flex flex-col gap-card-gap">
        {tasks.slice(0, shown).map(({ proposal, action, until }, i) => (
          <li key={String(proposal.id)}>
            <Link
              href={treasuryRoutes.proposal(contractId, proposal.id)}
              className={cn(
                "flex min-h-14 items-center gap-3 rounded-md px-4 py-3 pressable-row",
                i === 0 ? "bg-primary-bg text-primary-fg hover:opacity-90" : "border border-border-control text-text-1 hover:bg-surface-tint",
              )}
            >
              <Icon icon={TASK_ICON[action]} className="shrink-0" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-button">{c.action[action](proposal.id)}</span>
                <span className="text-label opacity-75">
                  <Meta parts={[describeProposal(proposal, token.code), now !== null && until > now && c.left(formatDuration(until - now, 1))]} />
                </span>
              </span>
              <Icon icon="chevronRight" className="shrink-0" />
            </Link>
          </li>
        ))}
      </ul>
      {tasks.length > shown && (
        <Button variant="secondary" icon="chevronDown" onClick={() => show(shown + PROPOSAL_PAGE)}>
          {c.more}
        </Button>
      )}
    </Section>
  );
}

/** Newest first. What the account can do now is not here, but in `TaskList`. */
export function ProposalList({ proposals, now, isMember }: { proposals: ReturnType<typeof useProposals>; now: bigint | null; isMember: boolean }) {
  const { contractId, status, stale } = useTreasury();
  const { tasks, others, limit, setLimit, read, reload } = proposals;
  const skeleton = useSkeletonClass();
  const count = status.proposalCount;
  const rows = others.slice(0, limit);
  const hasMore = others.length > limit || count > BigInt(read);
  // With old rows still there, the notice of the whole page can say it already.
  const failed = proposals.error !== undefined && !(stale && proposals.data);
  if (tasks.length > 0 && rows.length === 0 && !hasMore && !failed) return null;

  return (
    <Section title={tasks.length > 0 ? c.otherProposals : c.proposalsTitle}>
      {failed && (
        <Notice
          tone="danger"
          title={c.proposalsFailed}
          action={
            <Button variant="secondary" icon="retry" onClick={reload} className="md:w-auto md:self-start">
              {copy.common.retry}
            </Button>
          }
        >
          {errorMessage(proposals.error)}
        </Notice>
      )}
      {proposals.status === "loading" ? (
        <SkeletonList count={Math.min(3, Number(count))} className={skeleton} />
      ) : proposals.status === "error" ? null : count === 0n ? (
        <EmptyState
          title={c.proposalsEmptyTitle}
          body={c.proposalsEmptyBody}
          action={
            isMember && (
              <Button asChild variant="secondary" icon="proposePayment">
                <Link href={treasuryRoutes.proposePayment(contractId)}>{c.proposePayment}</Link>
              </Button>
            )
          }
        />
      ) : (
        <>
          <ul className="flex flex-col gap-card-gap">
            {rows.map((item) => (
              <li key={String(item.row.id)}>
                <Row item={item} now={now} />
              </li>
            ))}
          </ul>
          {hasMore && (
            <>
              <Button
                variant="secondary"
                icon="chevronDown"
                onClick={() => setLimit(limit + PROPOSAL_PAGE)}
                loading={read < limit && count > BigInt(read)}
                loadingLabel={copy.common.loading}
              >
                {c.more}
              </Button>
              <p className="text-caption text-text-2 tabular">{c.shown(tasks.length + rows.length, count)}</p>
            </>
          )}
        </>
      )}
    </Section>
  );
}

function Row({ item: { row, mark }, now }: { item: ProposalListItem; now: bigint | null }) {
  const { contractId, token } = useTreasury();
  const href = treasuryRoutes.proposal(contractId, row.id);
  if (!row.proposal) return <ListRow href={href} title={c.number(row.id)} meta={c.proposalFailed} />;

  const { kind, phase } = row.proposal;
  const isChange = kind.tag === "ConfigChange";
  const step = (isChange && phase in changePhases ? changePhases[phase as keyof typeof changePhases] : phases[phase]).title;
  const ends = stepEnds(row.proposal);
  const time = ends === null || now === null ? null : ends > now ? c.left(formatDuration(ends - now, 1)) : c.stepOver;
  return (
    <ListRow
      href={href}
      leading={<Icon icon={isChange ? "settingsChange" : "pay"} className="shrink-0 text-text-2" />}
      title={describeProposal(row.proposal, token.code)}
      meta={
        <Meta
          parts={[
            mark && (
              <MetaMark icon={mark === "canCancel" ? "cancelVote" : "warning"} iconClassName={mark === "canCancel" ? undefined : "text-warning"}>
                {mark === "canCancel" ? c.canCancel : c.cannotPay[mark]}
              </MetaMark>
            ),
            c.number(row.id),
            step,
            time,
          ]}
        />
      }
    />
  );
}

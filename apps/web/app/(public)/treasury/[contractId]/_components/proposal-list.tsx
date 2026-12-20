"use client";

import { useEffect, useRef, useState } from "react";
import { formatAmount, type ProposalState } from "@lihim/treasury";
import { Button, EmptyState, Icon, ListRow, Notice, SkeletonList } from "@/components";
import { copy } from "@/lib/copy";
import { useQuery } from "@/lib/data/hooks";
import { truncateMiddle } from "@/lib/format";
import { treasuryCopy } from "@/lib/treasury/copy";
import { errorMessage } from "@/lib/treasury/errors";
import { PROPOSAL_PAGE, arrange, loadProposalRows, type ProposalListItem, type Viewer } from "@/lib/treasury/proposal-list";
import { stepEnds } from "@/lib/treasury/proposals";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { formatDuration } from "@/lib/treasury/time";
import { useTreasury } from "@/lib/treasury/treasury-context";
import { useReloadOn } from "./use-reload-on";

const c = treasuryCopy.home;
const { phases, changePhases } = treasuryCopy.proposal;

/** Newest first, with the proposals that wait for the connected account at the top. */
export function ProposalList({ viewer, now }: { viewer: Viewer | null; now: bigint | null }) {
  const { contractId, status } = useTreasury();
  const [limit, setLimit] = useState(PROPOSAL_PAGE);
  const settled = useRef(new Map<bigint, ProposalState>());
  const { data, error, reload, ...query } = useQuery(
    () => loadProposalRows(contractId, status.proposalCount, limit, viewer, settled.current),
    [contractId, viewer?.address],
  );
  useReloadOn(status, reload);
  useReloadOn(limit, reload);

  // The contract works out the next step itself, so read again until its clock has passed the end too.
  const stepOver = now !== null && Boolean(data?.some(({ proposal }) => proposal && (stepEnds(proposal) ?? now + 1n) <= now));
  useEffect(() => {
    if (!stepOver) return;
    const timer = setTimeout(reload, 5_000);
    return () => clearTimeout(timer);
  }, [stepOver, data, reload]);

  if (query.status === "loading") return <SkeletonList />;
  if (query.status === "error") {
    return (
      <Notice
        tone="danger"
        title={c.proposalsFailed}
        action={
          <Button variant="secondary" icon="retry" onClick={reload}>
            {copy.common.retry}
          </Button>
        }
      >
        {errorMessage(error)}
      </Notice>
    );
  }
  if (!data?.length) return <EmptyState title={c.proposalsEmptyTitle} body={c.proposalsEmptyBody} />;

  return (
    <>
      <ul className="flex flex-col gap-card-gap">
        {arrange(data, viewer, now ?? 0n).map((item) => (
          <li key={String(item.row.id)}>
            <Row item={item} now={now} />
          </li>
        ))}
      </ul>
      {status.proposalCount > BigInt(data.length) && (
        <>
          <p className="text-caption text-text-2 tabular">{c.shown(data.length, status.proposalCount)}</p>
          <Button
            variant="secondary"
            onClick={() => setLimit(data.length + PROPOSAL_PAGE)}
            loading={data.length < limit}
            loadingLabel={copy.common.loading}
          >
            {c.more}
          </Button>
        </>
      )}
    </>
  );
}

function Row({ item: { row, action }, now }: { item: ProposalListItem; now: bigint | null }) {
  const { contractId, token } = useTreasury();
  const href = treasuryRoutes.proposal(contractId, row.id);
  if (!row.proposal) return <ListRow href={href} title={c.number(row.id)} meta={c.proposalFailed} />;

  const { kind, phase } = row.proposal;
  const step = (kind.tag === "ConfigChange" && phase in changePhases ? changePhases[phase as keyof typeof changePhases] : phases[phase]).title;
  const ends = stepEnds(row.proposal);
  const time = ends === null || now === null ? null : ends > now ? c.left(formatDuration(ends - now, 2)) : c.stepOver;
  return (
    <ListRow
      href={href}
      title={
        kind.tag === "Payment"
          ? c.pay(`${formatAmount(kind.values[0].amount)} ${token.code}`, truncateMiddle(kind.values[0].recipient, 4, 4))
          : c.changeSettings
      }
      status={
        action && (
          <span className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full border border-border-control px-2.5 text-caption font-medium text-text-1">
            <Icon icon="alert" size={14} />
            {c.action[action]}
          </span>
        )
      }
      meta={
        <span className="tabular">
          {[c.number(row.id), step, time].filter(Boolean).join(" · ")}
        </span>
      }
    />
  );
}

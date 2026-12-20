"use client";

import type { TreasuryEvent } from "@lihim/treasury";
import { Button, Card, Icon, Notice, SkeletonList, type IconName } from "@/components";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { explorerUrl } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import { describeEvent, loadActivity } from "@/lib/treasury/history";
import { useTreasury } from "@/lib/treasury/treasury-context";
import { formatDateTime } from "../[proposalId]/_components/proposal-steps";
import { useKeptQuery } from "./use-kept-query";
import { useReloadOn } from "./use-reload-on";
import { useShown } from "./use-shown";
import { useSkeletonClass } from "./use-skeleton-class";

const c = treasuryCopy.history;
const PAGE = 10;

const ICONS: Record<TreasuryEvent["type"], IconName> = {
  deposit: "deposit",
  executed: "pay",
  proposed: "proposePayment",
  proposed_config: "settingsChange",
  config_changed: "settingsChange",
  committed: "seal",
  revealed: "reveal",
  approved: "approve",
  cancel_vote: "cancelVote",
  cancelled: "reject",
  unknown: "info",
};

/** What happened in the treasury, newest first. It comes from events; everything else on the page is contract state. */
export function ActivityList() {
  const { contractId, status, token, stale } = useTreasury();
  const { shown, list, show } = useShown<HTMLOListElement>(5);
  const { data, reload, ...query } = useKeptQuery(() => loadActivity(status), [contractId]);
  useReloadOn(status, reload);
  const skeleton = useSkeletonClass();

  if (query.status === "loading") return <SkeletonList className={skeleton} />;
  // With old rows still there, the notice of the whole page can say it already.
  const failed = query.error !== undefined && !(stale && data) && (
    <Notice
      tone="warning"
      title={c.failed}
      action={
        <Button variant="secondary" icon="retry" onClick={reload} className="md:w-auto md:self-start">
          {copy.common.retry}
        </Button>
      }
    >
      {c.failedBody}
    </Notice>
  );
  if (!data) return failed;

  const { events, missing, keptDays } = data;
  return (
    <>
      {failed}
      {events.length === 0 ? (
        <p className="text-body text-text-2">{c.empty(keptDays)}</p>
      ) : (
        <Card className="overflow-clip p-0">
          <ol ref={list} className="divide-y divide-border">
            {events.slice(0, shown).map((event, i) => {
              const money = event.type === "deposit" || event.type === "executed";
              return (
                // Counted from the oldest, so a new event does not change the keys of the others.
                <li key={events.length - i}>
                  <a
                    href={explorerUrl.transaction(event.txHash)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-start gap-3 px-card py-3 pressable-row -outline-offset-2 hover:bg-surface-raised"
                  >
                    <Icon icon={ICONS[event.type] ?? "info"} className={cn("mt-0.5 shrink-0", money ? "text-text-1" : "text-text-3")} />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className={cn("text-body wrap-anywhere", money ? "font-medium text-text-1" : "text-text-2")}>
                        {describeEvent(event, token.code)}
                      </span>
                      <time dateTime={event.at} className="text-caption text-text-3 tabular">
                        {formatDateTime(BigInt(Math.floor(Date.parse(event.at) / 1000)))}
                      </time>
                      <span className="sr-only">{treasuryCopy.tx.viewTransaction}</span>
                    </span>
                    <Icon icon="external" size={16} className="mt-1 shrink-0 text-text-3" />
                  </a>
                </li>
              );
            })}
          </ol>
        </Card>
      )}
      {events.length > shown && (
        <Button variant="secondary" icon="chevronDown" onClick={() => show(shown + PAGE)}>
          {c.more}
        </Button>
      )}
      {missing && <p className="text-caption text-text-2">{missing === "truncated" ? c.truncated(keptDays) : c.unlistedFunds}</p>}
    </>
  );
}

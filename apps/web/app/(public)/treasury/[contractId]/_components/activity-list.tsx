"use client";

import { useState } from "react";
import { Button, Card, Notice, SkeletonList } from "@/components";
import { copy } from "@/lib/copy";
import { useQuery } from "@/lib/data/hooks";
import { formatDate, formatTime } from "@/lib/format";
import { treasuryCopy } from "@/lib/treasury/copy";
import { describeEvent, loadActivity } from "@/lib/treasury/history";
import { useTreasury } from "@/lib/treasury/treasury-context";
import { ExplorerLink } from "../../_components/tx-notice";
import { useReloadOn } from "./use-reload-on";

const c = treasuryCopy.history;
const PAGE = 10;

/** What happened in the treasury, newest first. It comes from events; everything else on the page is contract state. */
export function ActivityList() {
  const { contractId, status, token } = useTreasury();
  const [shown, setShown] = useState(PAGE);
  const { data, reload, ...query } = useQuery(() => loadActivity(status), [contractId]);
  useReloadOn(status, reload);

  if (query.status === "loading") {
    return (
      <>
        <p className="text-label text-text-2">{c.loading}</p>
        <SkeletonList />
      </>
    );
  }
  if (query.status === "error" || !data) {
    return (
      <Notice
        tone="warning"
        title={c.failed}
        action={
          <Button variant="secondary" icon="retry" onClick={reload}>
            {copy.common.retry}
          </Button>
        }
      >
        {c.failedBody}
      </Notice>
    );
  }

  const { events, missing, keptDays } = data;
  return (
    <>
      {events.length === 0 ? (
        <p className="text-body text-text-2">{c.empty(keptDays)}</p>
      ) : (
        <Card className="py-0">
          <ol className="divide-y divide-border">
            {events.slice(0, shown).map((event, i) => (
              // Counted from the oldest, so a new event does not change the keys of the others.
              <li key={events.length - i} className="flex flex-col pt-3 md:flex-row md:items-center md:gap-4 md:py-1">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <p className="text-body break-words text-text-1">{describeEvent(event, token.code)}</p>
                  <time dateTime={event.at} className="text-caption text-text-2 tabular">
                    {formatDate(event.at)}, {formatTime(event.at)}
                  </time>
                </div>
                <ExplorerLink hash={event.txHash} />
              </li>
            ))}
          </ol>
        </Card>
      )}
      {events.length > shown && (
        <Button variant="secondary" onClick={() => setShown(shown + PAGE)}>
          {c.more}
        </Button>
      )}
      {missing && <p className="text-label text-text-2">{missing === "truncated" ? c.truncated(keptDays) : c.unlistedFunds}</p>}
    </>
  );
}

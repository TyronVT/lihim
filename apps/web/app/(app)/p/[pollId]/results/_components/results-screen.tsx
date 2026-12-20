"use client";

import Link from "next/link";
import { useEffect } from "react";
import {
  Amount,
  AppBar,
  Button,
  Card,
  FooterLinks,
  HIDE_IN_SHELL_LG,
  Icon,
  ResultBar,
  Screen,
  ShellHeader,
  TurnoutMeter,
  useCurrentGroup,
} from "@/components";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { repo, type Group, type Poll, type PollResult } from "@/lib/data";
import { formatAgo, formatAverage, formatWhen } from "@/lib/format";
import { isSmallGroup, optionLabel, pollDisplayStatus } from "@/lib/poll";
import { StaleLine, useLiveQuery } from "../../../../_shell/live-query";
import { ClosingTime } from "../../../../_shell/meta";
import { PollLoadError, PollLoading, PollNotFound } from "../../_components/states";

/** TODO: replace polling with a Supabase Realtime subscription on poll_results. */
const LIVE_REFRESH_MS = 30_000;

interface ResultsData {
  poll: Poll;
  group: Group | null;
  result: PollResult;
}

async function loadResults(pollId: string): Promise<ResultsData | null> {
  const poll = await repo.getPoll(pollId);
  if (!poll || poll.status === "draft") return null;
  const [group, result] = await Promise.all([repo.getGroup(poll.groupId), repo.getResults(pollId)]);
  return { poll, group, result };
}

export function ResultsScreen({ pollId }: { pollId: string }) {
  const query = useLiveQuery(pollId, () => loadResults(pollId));
  const data = query.status === "success" ? query.data.data : null;
  const open = data?.poll.status === "open";
  const { reload } = query;
  useCurrentGroup(data?.poll.groupId);

  useEffect(() => {
    if (!open) return;
    const t = setInterval(reload, LIVE_REFRESH_MS);
    return () => clearInterval(t);
  }, [open, reload]);

  if (query.status === "loading") return <PollLoading title={copy.results.title} width="full" />;
  if (query.status === "error") return <PollLoadError onRetry={query.reload} />;
  if (!data) return <PollNotFound />;

  const { poll, group, result } = data;
  const closed = pollDisplayStatus(poll) === "closed";
  const back = { href: `/g/${encodeURIComponent(poll.groupId)}`, label: group?.name ?? copy.vote.backToGroup };
  // While the results are hidden, the sentence about them says when the poll closes.
  const closing = !result.hidden && <ClosingTime poll={poll} />;

  return (
    <>
      <AppBar title={copy.results.title} backHref={back.href} backLabel={back.label} settings />
      <Screen
        width="full"
        className="animate-fade-in"
        header={<ShellHeader back={back} title={poll.title} context={closing} />}
        // From lg: the turnout and the check beside the tally. Below that they come after it.
        rail={
          <>
            <div className="flex flex-col gap-2">
              <TurnoutMeter answered={result.votersCount} total={result.frozenSize} />
              {!closed && result.updatedAt && !query.data.stale && (
                <p className="text-caption text-text-3">{copy.results.updated(formatAgo(result.updatedAt))}</p>
              )}
            </div>

            {/* R15: the verify page covers closed polls only. */}
            {closed ? (
              <div className="flex flex-col gap-3">
                <p className="flex items-start gap-2 text-label text-text-2">
                  <Icon icon="verified" className="shrink-0 text-success" />
                  <span>
                    {copy.results.verified} {copy.results.verifyRailBody}
                  </span>
                </p>
                <Button asChild variant="secondary" icon="verify">
                  <Link href={`/verify/${encodeURIComponent(poll.id)}`}>{copy.results.checkCount}</Link>
                </Button>
              </div>
            ) : (
              <p className="text-label text-text-2">{copy.results.verifyAfterClose}</p>
            )}

            <FooterLinks />
          </>
        }
      >
        {query.data.stale && <StaleLine query={query.data} onRetry={query.reload} />}

        <header className={cn("flex flex-col gap-2", HIDE_IN_SHELL_LG)}>
          <h2 className="text-title wrap-anywhere text-text-1">{poll.title}</h2>
          {closing && <p className="text-label text-text-2">{closing}</p>}
        </header>

        {/* The tallies change while the poll is open; announce the new result politely. */}
        <div aria-live="polite">
          <Headline poll={poll} result={result} closed={closed} />
        </div>

        {!result.hidden && result.rows && result.votersCount > 0 && (
          <div className="flex flex-col gap-card-gap">
            <Card className="flex flex-col gap-5">
              {result.rows.map((row) => (
                <ResultBar
                  key={row.value}
                  label={poll.kind === "rating" ? copy.vote.ratingAria(row.value) : row.label}
                  count={row.count}
                  total={result.votersCount}
                  leading={result.leadingValues.includes(row.value)}
                />
              ))}
            </Card>
            {!closed && <p className="text-caption text-text-3">{copy.results.live}</p>}
          </div>
        )}

        {isSmallGroup(result.frozenSize) && (
          <p className="flex items-start gap-2 text-label text-text-2">
            <Icon icon="warning" className="shrink-0 text-warning" />
            {copy.results.smallGroupBody}
          </p>
        )}
      </Screen>
    </>
  );
}

/** The result in one line: the leading option (its numbers are in the bars) or the average rating. */
function Headline({ poll, result, closed }: { poll: Poll; result: PollResult; closed: boolean }) {
  if (result.hidden) {
    return (
      <Card className="flex items-start gap-3">
        <Icon icon="closing" className="mt-0.5 shrink-0 text-text-2" />
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-heading text-text-1">{copy.results.hiddenUntil(formatWhen(poll.closesAt))}</p>
          <p className="text-body text-text-2">{copy.results.hiddenNote}</p>
        </div>
      </Card>
    );
  }

  const leading = result.leadingValues;
  if (result.votersCount === 0 || !result.rows || leading.length === 0) {
    return <p className="text-heading text-text-1">{closed ? copy.results.noAnswersClosed : copy.results.noAnswers}</p>;
  }

  if (poll.kind === "rating" && result.average !== null) {
    return (
      <p className="flex flex-col">
        <span className="text-label text-text-2">{copy.results.averageLabel}</span>
        <Amount size="number" value={formatAverage(result.average)} unit={copy.results.averageUnit} />
      </p>
    );
  }

  if (leading.length > 1) {
    return (
      <div className="flex flex-col gap-1">
        <p className="text-display text-text-1">{copy.results.tie}</p>
        <p className="text-label wrap-anywhere text-text-2">{copy.results.tiedOptions(leading.map((v) => optionLabel(poll.options, v)))}</p>
      </div>
    );
  }

  return <p className="text-display wrap-anywhere text-text-1">{copy.results.leading(optionLabel(poll.options, leading[0]!))}</p>;
}

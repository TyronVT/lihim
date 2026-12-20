"use client";

import { useId, useMemo, useState } from "react";
import {
  Button,
  Card,
  DataTable,
  EmptyState,
  FocusedTopBar,
  HashChip,
  HIDE_IN_SHELL_LG,
  Icon,
  Notice,
  PageHeader,
  ResultBar,
  Screen,
  Section,
  ShellHeader,
  Skeleton,
  SummaryList,
  TurnoutMeter,
  type DataTableColumn,
} from "@/components";
import { Link } from "@/components/link";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/cn";
import { repo, type AuditRow, type Poll, type PollAudit, type PollOption, type PollResultRow } from "@/lib/data";
import { useQuery } from "@/lib/data/hooks";
import { env } from "@/lib/env";
import { formatCount, formatDate, formatTime } from "@/lib/format";
import { optionLabel } from "@/lib/poll";
import { LANDING } from "@/lib/routes";
import { SKELETON_NOW } from "@/lib/skeleton-now";

const PAGE_SIZE = 50;

/**
 * What the public record has for this link:
 * - closed: the full audit (recount + every answer)
 * - open:   still open, turnout only (the record is published when it closes)
 * - missing: no poll with this link (or one this page may not show, e.g. a draft)
 */
type PublicRecord =
  | { kind: "closed"; audit: PollAudit }
  | { kind: "open"; poll: Poll }
  | { kind: "missing" };

/**
 * `getPollAudit` only knows closed polls, so "still open" vs "not found" is told apart with
 * `getPoll`. That read is members-only (RLS), so a signed-out visitor on Supabase sees an open
 * poll as "not found" until the public view exposes open polls' status, closing time and turnout.
 */
async function loadRecord(pollId: string): Promise<PublicRecord> {
  const audit = await repo.getPollAudit(pollId);
  if (audit) return { kind: "closed", audit };
  const poll = await repo.getPoll(pollId).catch(() => null);
  if (poll?.status === "open") return { kind: "open", poll };
  return { kind: "missing" };
}

/**
 * Tally rebuilt on this device from the individual answers, so the page doesn't just
 * repeat a number the server handed it.
 *
 * TODO(M2): `getPollAudit` reads the `public_poll_audit` view (or the mock). For the footer's
 * promise to be literally true, rebuild `rows` client-side from Stellar RPC `getEvents`
 * ("voted", poll_id) → (nullifier, choice) on LihimPolls (env.stellarRpcUrl / pollsContractId)
 * and check `frozenRoot`/`frozenSize` against the "poll_created" event.
 */
function recount(audit: PollAudit) {
  const counts = new Map<number, number>();
  let unknown = 0;
  const known = new Set(audit.options.map((o) => o.value));
  for (const row of audit.rows) {
    if (!known.has(row.choice)) unknown++;
    else counts.set(row.choice, (counts.get(row.choice) ?? 0) + 1);
  }
  const tally: PollResultRow[] = audit.options.map((o) => ({ ...o, count: counts.get(o.value) ?? 0 }));
  const counted = audit.rows.length - unknown;
  const published = new Map(audit.tally.map((r) => [r.value, r.count]));
  const matches =
    unknown === 0 &&
    audit.votersCount === audit.rows.length &&
    tally.every((r) => published.get(r.value) === r.count);
  const max = Math.max(0, ...tally.map((r) => r.count));
  const leading = max === 0 ? [] : tally.filter((r) => r.count === max).map((r) => r.value);
  return { tally, counted, unknown, matches, leading, published };
}

function answerLabel(audit: PollAudit, choice: number, options: PollOption[]): string {
  if (!options.some((o) => o.value === choice)) return copy.verify.answerUnknown;
  return audit.kind === "rating" ? copy.vote.ratingAria(choice) : optionLabel(options, choice);
}

function rowLabel(audit: PollAudit, row: PollResultRow): string {
  return audit.kind === "rating" ? copy.vote.ratingAria(row.value) : row.label;
}

/** Explorer link for the polls contract, derived from the configured tx base. */
function contractUrl(contractId: string): string | null {
  if (!env.explorerTxUrl || !contractId) return null;
  return `${env.explorerTxUrl.replace(/\/tx\/?$/, "/contract/")}${encodeURIComponent(contractId)}`;
}

/** L9 while it opens: from loading.tsx, and then while the public record is read. */
export function VerifyLoading() {
  return (
    <>
      <FocusedTopBar className="lg:hidden" />
      <Screen wide className={SKELETON_NOW} header={<ShellHeader title={copy.verify.title} context={copy.verify.intro} />}>
        <Recounting />
      </Screen>
    </>
  );
}

/**
 * L9 — Verify this poll (public, no session, no cookies). Compact: the focused top bar (R8)
 * instead of an AppBar, then the compact order. ≥ lg (focused shell, 960): ShellHeader with the
 * question and the intro line; the new count and the summary stay in view beside all the answers.
 */
export function VerifyScreen({ pollId }: { pollId: string }) {
  const query = useQuery(() => loadRecord(pollId), [pollId]);
  if (query.status === "loading") return <VerifyLoading />;
  const record = query.status === "success" ? query.data : null;

  const title = record?.kind === "closed" ? record.audit.title : record?.kind === "open" ? record.poll.title : copy.verify.title;
  const context = record?.kind === "closed" ? `${record.audit.groupName} · ${copy.verify.intro}` : copy.verify.intro;

  return (
    <>
      <FocusedTopBar className="lg:hidden" />
      <Screen wide header={<ShellHeader title={title} context={context} />}>
        {query.status === "error" && (
          <>
            <IntroHeader title={copy.verify.title} />
            <Notice
              tone="danger"
              title={copy.verify.unreachable}
              action={
                <Button variant="secondary" icon="retry" onClick={query.reload}>
                  {copy.verify.retry}
                </Button>
              }
            />
          </>
        )}
        {record?.kind === "missing" && (
          <>
            <h1 className="sr-only lg:hidden">{copy.verify.title}</h1>
            <EmptyState
              illustration="verified"
              title={copy.verify.notFound}
              action={
                <Button asChild variant="secondary" icon="arrowRight">
                  <Link href={LANDING}>{copy.verify.goHome}</Link>
                </Button>
              }
            />
          </>
        )}
        {record?.kind === "open" && <StillOpen poll={record.poll} />}
        {record?.kind === "closed" && <AuditView audit={record.audit} />}
      </Screen>
    </>
  );
}

/**
 * Compact heading block: the h1 (the top bar has none), the group, and the R8 intro line.
 * Hidden at ≥ lg, where the ShellHeader shows the same things.
 */
function IntroHeader({ title, groupName }: { title: string; groupName?: string }) {
  return (
    <div className={cn("flex flex-col gap-3", HIDE_IN_SHELL_LG)}>
      <PageHeader level={1} title={title} description={groupName} />
      <p className="text-body text-text-2">{copy.verify.intro}</p>
    </div>
  );
}

/** Recounting: skeletons in the final layout, tally skeleton + "Recounting from the public record…". */
function Recounting() {
  return (
    <>
      <div className={cn("flex flex-col gap-3", HIDE_IN_SHELL_LG)}>
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-5 w-full" />
      </div>
      <div className="grid grid-cols-1 gap-section lg:grid-cols-2">
        <Section title={copy.verify.recounted}>
          <p role="status" className="text-body text-text-2">
            {copy.verify.recounting}
          </p>
          <Card className="flex flex-col gap-5">
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </Card>
        </Section>
        <Skeleton className="hidden h-80 lg:block" />
      </div>
    </>
  );
}

/** Still open: the record isn't complete yet, so turnout only (safe to show live). */
function StillOpen({ poll }: { poll: Poll }) {
  const when = `${formatDate(poll.closesAt)}, ${formatTime(poll.closesAt)}`;
  return (
    <>
      <IntroHeader title={poll.title} />
      <Notice tone="info" icon="closing" title={copy.verify.stillOpenTitle}>
        {copy.verify.stillOpen(when)}
        <TurnoutMeter answered={poll.votersCount} total={poll.frozenSize} className="mt-3" />
      </Notice>
    </>
  );
}

function AuditView({ audit }: { audit: PollAudit }) {
  const result = useMemo(() => recount(audit), [audit]);
  const link = contractUrl(audit.contractId);

  return (
    <>
      <IntroHeader title={audit.title} groupName={audit.groupName} />

      <div className="grid animate-fade-in grid-cols-1 gap-section lg:grid-cols-2 lg:items-start">
        <div className="flex min-w-0 flex-col gap-section lg:sticky lg:top-(--rail-top,32px)">
          <Section title={copy.verify.recounted}>
            {result.matches ? (
              <>
                <p role="status" className="flex items-start gap-2 text-body text-text-1">
                  <Icon icon="verified" className="mt-0.5 shrink-0 text-success" />
                  {copy.verify.recountMatches}
                </p>
                <Card className="flex flex-col gap-5">
                  {result.tally.map((row) => (
                    <ResultBar
                      key={row.value}
                      label={rowLabel(audit, row)}
                      count={row.count}
                      total={result.counted}
                      leading={result.leading.includes(row.value)}
                    />
                  ))}
                </Card>
              </>
            ) : (
              <Mismatch audit={audit} result={result} />
            )}
          </Section>

          <Section title={copy.verify.summary}>
            <SummaryList
              className="bg-surface"
              items={[
                { label: copy.verify.answers, value: formatCount(audit.votersCount) },
                { label: copy.verify.membersAtOpen, value: formatCount(audit.frozenSize) },
                { label: copy.verify.closedOn, value: `${formatDate(audit.closedAt)}, ${formatTime(audit.closedAt)}` },
                {
                  label: copy.verify.groupFingerprint,
                  value: <HashChip value={audit.frozenRoot} label={copy.verify.groupFingerprint} className="lg:-my-3" />,
                },
              ]}
            />
          </Section>
        </div>

        <AnswerList audit={audit} />
      </div>

      <footer className="flex flex-col gap-3 border-t border-border pt-6">
        <p className="text-label text-text-2">
          {copy.verify.footer} {copy.verify.footnote}{" "}
          {link && (
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              className="text-text-1 underline underline-offset-4 hover:no-underline"
            >
              {copy.verify.footnoteLink}
              {/* Outside link: trailing, sized to the caption line. */}
              <Icon icon="external" size={14} className="ml-0.5 inline-block align-[-2px]" />
            </a>
          )}
        </p>
        <p className="font-mono text-mono text-text-3">{copy.verify.recordRef(audit.chainPollId)}</p>
      </footer>
    </>
  );
}

/** Mismatch: `--danger` card, both numbers per option ("Lihim shows" vs "Recount"). */
function Mismatch({ audit, result }: { audit: PollAudit; result: ReturnType<typeof recount> }) {
  return (
    <Notice tone="danger" title={copy.verify.mismatchTitle}>
      <table className="mt-2 w-full border-collapse text-left text-label">
        <caption className="sr-only">{copy.verify.mismatchTitle}</caption>
        <thead>
          <tr className="border-b border-border text-caption text-text-2">
            <th scope="col" className="py-2 pr-3 font-normal">
              {copy.verify.colAnswer}
            </th>
            <th scope="col" className="py-2 pr-3 text-right font-normal">
              {copy.verify.mismatchShown}
            </th>
            <th scope="col" className="py-2 text-right font-normal">
              {copy.verify.mismatchRecount}
            </th>
          </tr>
        </thead>
        <tbody>
          {result.tally.map((row) => {
            const shown = result.published.get(row.value) ?? 0;
            return (
              <tr key={row.value} className="border-b border-border last:border-b-0">
                <th scope="row" className="py-2 pr-3 font-normal text-text-1">
                  {rowLabel(audit, row)}
                </th>
                <td className="py-2 pr-3 text-right tabular text-text-1">{formatCount(shown)}</td>
                <td className={cn("py-2 text-right tabular", shown === row.count ? "text-text-1" : "text-danger")}>
                  {formatCount(row.count)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {result.unknown > 0 && <span className="mt-2 block">{copy.verify.unknownAnswers(result.unknown)}</span>}
    </Notice>
  );
}

/**
 * "Every answer": compact keeps the "Show all" expand (paged in 50s); ≥ lg shows the DataTable
 * right away, also paged, in the scroll of the page. Only one is displayed at a time.
 */
function AnswerList({ audit }: { audit: PollAudit }) {
  const total = audit.rows.length;
  return (
    <Section title={copy.verify.tableTitle}>
      {total === 0 ? (
        <p className="text-body text-text-2">{copy.verify.noRows}</p>
      ) : (
        <>
          <div className="lg:hidden">
            <AnswerTable audit={audit} />
          </div>
          <div className="hidden flex-col gap-3 lg:flex">
            <p className="text-caption text-text-2">{copy.verify.tableCaption}</p>
            <AnswerDataTable audit={audit} />
          </div>
        </>
      )}
    </Section>
  );
}

type IndexedRow = AuditRow & { index: number };

function AnswerDataTable({ audit }: { audit: PollAudit }) {
  const rows = useMemo<IndexedRow[]>(() => audit.rows.map((r, i) => ({ ...r, index: i + 1 })), [audit.rows]);
  const [shown, setShown] = useState(PAGE_SIZE);
  const columns: DataTableColumn<IndexedRow>[] = [
    {
      key: "index",
      header: copy.verify.colIndex,
      width: "4rem",
      sortValue: (r) => r.index,
      cell: (r) => <span className="font-mono text-mono text-text-3 tabular">{r.index}</span>,
    },
    {
      key: "receipt",
      header: copy.verify.colReceipt,
      cell: (r) => <HashChip value={r.nullifier} label={`${copy.verify.colReceipt} ${r.index}`} />,
    },
    {
      key: "answer",
      header: copy.verify.colAnswer,
      align: "end",
      sortValue: (r) => answerLabel(audit, r.choice, audit.options),
      cell: (r) => <span className="text-label text-text-1">{answerLabel(audit, r.choice, audit.options)}</span>,
    },
  ];
  return (
    <>
      <DataTable columns={columns} rows={rows} rowKey={(r) => r.nullifier} caption={copy.verify.tableTitle} limit={shown} />
      <ShowMore shown={shown} total={rows.length} onShow={setShown} />
    </>
  );
}

function ShowMore({ shown, total, onShow }: { shown: number; total: number; onShow: (n: number) => void }) {
  if (shown >= total) return null;
  return (
    <Button variant="secondary" icon="chevronDown" onClick={() => onShow(shown + PAGE_SIZE)}>
      {copy.verify.showMore(Math.min(PAGE_SIZE, total - shown))}
    </Button>
  );
}

/** Compact: # · receipt · answer. Collapsed by default; pages in 50s so big groups stay smooth. */
function AnswerTable({ audit }: { audit: PollAudit }) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(PAGE_SIZE);
  const regionId = useId();
  const total = audit.rows.length;
  const rows = audit.rows.slice(0, shown);

  return (
    <div className="flex flex-col gap-card-gap">
      <Button variant="secondary" aria-expanded={open} aria-controls={regionId} onClick={() => setOpen((o) => !o)}>
        <Icon icon="chevronDown" className={cn("transition-transform duration-appear ease-appear", open && "rotate-180")} />
        {open ? copy.verify.hideTable : copy.verify.showTable(total)}
      </Button>
      <div id={regionId} hidden={!open} className="flex flex-col gap-3">
        <p className="text-caption text-text-2">{copy.verify.tableCaption}</p>
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full border-collapse text-left">
            <caption className="sr-only">{copy.verify.tableTitle}</caption>
            <thead>
              <tr className="border-b border-border text-caption text-text-2">
                <th scope="col" className="w-12 px-3 py-2 font-normal">
                  {copy.verify.colIndex}
                </th>
                <th scope="col" className="px-3 py-2 font-normal">
                  {copy.verify.colReceipt}
                </th>
                <th scope="col" className="px-3 py-2 font-normal">
                  {copy.verify.colAnswer}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={row.nullifier} className="border-b border-border last:border-b-0">
                  <td className="px-3 py-2 font-mono text-mono text-text-3 tabular">{i + 1}</td>
                  <td className="px-3 py-2">
                    <HashChip value={row.nullifier} label={`${copy.verify.colReceipt} ${i + 1}`} />
                  </td>
                  <td className="px-3 py-2 text-label text-text-1">{answerLabel(audit, row.choice, audit.options)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ShowMore shown={shown} total={total} onShow={setShown} />
      </div>
    </div>
  );
}

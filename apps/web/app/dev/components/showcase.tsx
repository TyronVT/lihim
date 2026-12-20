"use client";

import { useRef, useState, type ReactNode } from "react";
import {
  AddCard,
  Amount,
  AnonymityBanner,
  AppBar,
  AppBarAction,
  Button,
  Card,
  ChoiceCards,
  ConfirmSheet,
  CopyButton,
  CountBadge,
  DataTable,
  EmptyState,
  FocusedTopBar,
  FooterLinks,
  HashChip,
  Icon,
  Icons,
  Illustration,
  ListRow,
  Lockup,
  Notice,
  OptionGroup,
  OptionRow,
  OverflowMenu,
  PageHeader,
  Panel,
  PinnedFooter,
  RatingRow,
  ResultBar,
  Screen,
  Section,
  SegmentedControl,
  Select,
  Sheet,
  ShellHeader,
  SkeletonList,
  SmallGroupWarning,
  StatusPill,
  StatusRow,
  Stepper,
  SummaryList,
  Switch,
  TextArea,
  TextField,
  ThemeSelect,
  TurnoutMeter,
  Wordmark,
  notify,
  type AnswerPhase,
  type DataTableColumn,
  type IconName,
} from "@/components";
import { Link } from "@/components/link";
import { copy } from "@/lib/copy";
import { MOCK_GROUP_IDS, RATING_OPTIONS, YES_NO_OPTIONS } from "@/lib/data/mock";
import type { PollOption } from "@/lib/data/types";
import { formatClosing, formatShortDate } from "@/lib/format";
import { castVote } from "@/lib/vote";

const SAMPLE_OPTIONS: PollOption[] = ["Tagaytay", "Baguio", "La Union", "We stay on campus"].map((label, value) => ({ value, label }));
const SAMPLE_HASH = "0x1a7f3a9c210b44e8d5c6f0a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3c91e";
// Fixed instant: render must be pure and server/client output must match.
const NOW = Date.parse("2026-10-22T02:00:00Z");
const DEMO_POLL = { id: "dev_poll", groupId: "dev_group", chainPollId: "999", frozenRoot: SAMPLE_HASH };

interface DemoMember {
  id: string;
  name: string;
  joined: number;
  admin?: boolean;
}

const DEMO_MEMBERS: DemoMember[] = [
  { id: "m1", name: "Ana Reyes", joined: NOW - 120 * 86_400_000, admin: true },
  { id: "m2", name: "Ella Dela Cruz", joined: NOW - 119 * 86_400_000 },
  { id: "m3", name: "Paolo Santos", joined: NOW - 40 * 86_400_000 },
  { id: "m4", name: "Bea Garcia", joined: NOW - 3 * 86_400_000 },
];

const MEMBER_COLUMNS: DataTableColumn<DemoMember>[] = [
  { key: "name", header: copy.roster.colName, cell: (m) => m.name, sortValue: (m) => m.name, width: "45%" },
  { key: "joined", header: copy.roster.colJoined, cell: (m) => formatShortDate(m.joined), sortValue: (m) => m.joined },
  { key: "role", header: copy.roster.colRole, cell: (m) => (m.admin ? copy.roster.adminTag : copy.roster.roleMember) },
  {
    key: "actions",
    header: copy.roster.colActions,
    headerHidden: true,
    align: "end",
    width: "4rem",
    cell: (m) =>
      m.admin ? null : (
        <OverflowMenu
          label={copy.roster.options(m.name)}
          className="text-text-3 group-hover/row:text-text-1"
          items={[{ label: copy.members.remove, icon: "removeMember", onSelect: () => {}, destructive: true }]}
        />
      ),
  },
];

const RECEIPTS = Array.from({ length: 24 }, (_, i) => ({
  n: i + 1,
  hash: `0x${(i * 2654435761 >>> 0).toString(16).padStart(8, "0")}${SAMPLE_HASH.slice(10)}`,
  answer: i % 3 === 0 ? "No" : "Yes",
}));

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Section title={title} className="border-t border-border pt-6">
      {children}
    </Section>
  );
}

function Label({ children }: { children: ReactNode }) {
  return <p className="text-caption text-text-3">{children}</p>;
}

/** Full L6 flow against the mock prover + mock relay: pick, then "Send answer" (P4). */
function VoteDemo({ kind }: { kind: "single" | "rating" }) {
  const [value, setValue] = useState<number | null>(null);
  const [phase, setPhase] = useState<"idle" | "proving" | "sending" | "recorded">("idle");
  const [error, setError] = useState<string | null>(null);
  const [simulateMs, setSimulateMs] = useState(1200);
  const busy = useRef(false);

  const answerPhase: AnswerPhase = phase === "idle" ? "idle" : phase === "recorded" ? "done" : "proving";

  const pick = (v: number) => {
    if (busy.current || phase === "recorded") return;
    setValue(v);
    setError(null);
  };

  const send = async () => {
    if (busy.current || value === null) return;
    const v = value;
    busy.current = true;
    setError(null);
    const res = await castVote(DEMO_POLL, v, {
      // Always the mock prover: DEMO_POLL isn't a real poll and has no member set.
      prover: "mock",
      simulateMs,
      onPhase: (p) => setPhase(p),
    });
    busy.current = false;
    if (res.status === "recorded") setPhase("recorded");
    else {
      setPhase("idle");
      setValue(null);
      setError(res.status === "already_answered" ? copy.vote.alreadyAnswered : copy.vote.notSent);
    }
  };

  const reset = () => {
    setPhase("idle");
    setValue(null);
    setError(null);
  };

  return (
    <div className="flex flex-col gap-4">
      <SegmentedControl
        label="Simulated proving time"
        value={String(simulateMs)}
        onValueChange={(v) => setSimulateMs(Number(v))}
        options={[
          { value: "1200", label: "1.2 s" },
          { value: "2500", label: "2.5 s" },
          { value: "5000", label: "5 s (slow)" },
        ]}
      />
      <AnonymityBanner>{copy.anonymity.bannerVote}</AnonymityBanner>
      {kind === "single" ? (
        <OptionGroup label="Where do we go for the retreat this term?" options={SAMPLE_OPTIONS} value={value} onSelect={pick} phase={answerPhase} />
      ) : (
        <RatingRow label="Rate the GA last Friday" value={value} onSelect={pick} phase={answerPhase} />
      )}
      {phase !== "recorded" && (
        <Button icon="send" onClick={send} disabled={value === null} loading={answerPhase === "proving"} loadingLabel={copy.vote.sending}>
          {copy.vote.send}
        </Button>
      )}
      {error && <Notice tone="danger" title={error} />}
      <Button variant="secondary" icon="undo" onClick={reset}>
        Reset demo
      </Button>
    </div>
  );
}

const SUMMARY = [
  { label: "Amount", value: <Amount value="1,250.5" unit="XLM" /> },
  { label: "To", value: <span className="font-mono text-mono">GA75…QCF2</span> },
  { label: "Memo", value: "Rent for January" },
];

/** Work of 2 s: the spinner waits 300 ms. Work of 200 ms: no spinner at all. */
function BusyDemo() {
  const [busy, setBusy] = useState(false);
  const run = (ms: number) => {
    setBusy(true);
    setTimeout(() => setBusy(false), ms);
  };
  return (
    <div className="flex flex-wrap gap-3 *:flex-1">
      <Button icon="send" loading={busy} loadingLabel="Sending…" onClick={() => run(2000)}>
        Send, 2 s
      </Button>
      <Button variant="secondary" size="large" icon="send" loading={busy} onClick={() => run(200)}>
        Send, 200 ms
      </Button>
    </div>
  );
}

export function Showcase() {
  const [checked, setChecked] = useState(true);
  const [kind, setKind] = useState("single");
  const [min, setMin] = useState(8);
  const [unit, setUnit] = useState("hours");
  const [choice, setChoice] = useState<string | null>("approve");
  const [type, setType] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <>
      <AppBar
        title="Components"
        backHref="/"
        right={<AppBarAction label="Who can see what" icon="anonymous" href="/privacy" />}
      />
      <Screen withFooter>
        <PageHeader level={2} title="Lihim components" description="Every primitive in every state. Toggle theme to check both." />
        <ThemeSelect />

        <Block title="Brand">
          <Lockup markSize={56} tagline={copy.brand.tagline} />
          <Lockup markSize={32} />
          <Wordmark size={28} />
        </Block>

        <Block title="Illustrations">
          <div className="flex flex-wrap items-end gap-4">
            {(["mark", "verified", "poll", "group"] as const).map((n) => (
              <div key={n} className="flex flex-col items-center gap-2">
                <Illustration name={n} size={96} />
                <span className="text-caption text-text-3">{n}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-4">
            <Illustration name="mark" size={48} />
            <Illustration name="mark" size={64} />
            <Illustration name="mark" size={160} alt="Lihim" />
          </div>
        </Block>

        <Block title="Type scale">
          <p className="text-number tabular">1,250.5</p>
          <p className="text-display">Where do we go for the retreat?</p>
          <p className="text-title">Screen title</p>
          <p className="text-heading">Card heading</p>
          <p className="text-button">Button label</p>
          <p className="text-body">Body text, 16/24 (15/22 from lg). Say what you think.</p>
          <p className="text-label">Label 14/20 medium</p>
          <p className="text-caption text-text-2">Caption 13/18 · text-2</p>
          <p className="text-caption text-text-3">Caption · text-3</p>
          <p className="font-mono text-mono">0x7f3a…c91e · mono 13/18</p>
          <p className="text-heading tabular">1,234 · 23 of 31 · 48%</p>
        </Block>

        <Block title="Colour tokens">
          <div className="grid grid-cols-3 gap-2">
            {[
              ["bg", "bg-bg"],
              ["surface", "bg-surface"],
              ["surface-raised", "bg-surface-raised"],
              ["border", "bg-border"],
              ["border-control", "bg-border-control"],
              ["accent", "bg-accent"],
              ["success", "bg-success"],
              ["warning", "bg-warning"],
              ["danger", "bg-danger"],
            ].map(([name, cls]) => (
              <div key={name} className="flex flex-col gap-1">
                <div className={`h-10 rounded-sm border border-border ${cls}`} />
                <span className="text-caption text-text-3">{name}</span>
              </div>
            ))}
          </div>
        </Block>

        <Block title="Icons (fixed mapping)">
          <Link
            href="/dev/icons"
            className="inline-flex min-h-12 items-center gap-2 self-start text-label text-text-2 underline underline-offset-4 hover:text-text-1"
          >
            Icon contact sheet
            <Icon icon="arrowRight" size={16} />
          </Link>
          <ul className="grid grid-cols-2 gap-3">
            {(Object.keys(Icons) as IconName[]).map((k) => (
              <li key={k} className="flex items-center gap-2 text-label text-text-2">
                <Icon icon={k} className="text-text-1" />
                {k}
              </li>
            ))}
          </ul>
        </Block>

        <Block title="Buttons">
          <Button icon="passkey">Sign in with passkey</Button>
          <Button icon="createGroup">Create group</Button>
          <Button variant="secondary" icon="invite">Invite link</Button>
          <Button variant="destructive" icon="removeMember">Remove member</Button>
          <Button variant="ghost" icon="anonymous">Who can see what</Button>
          <Label>busy: the spinner takes the place of the icon, the width stays</Label>
          <Button icon="createGroup" loading loadingLabel="Creating…">
            Create group
          </Button>
          <BusyDemo />
          <Label>off, and off with a reason (aria-disabled + onClick)</Label>
          <Button icon="pay" disabled>Pay now</Button>
          <Button icon="pay" aria-disabled onClick={() => notify("Wait until the delay ends.")}>
            Pay now
          </Button>
          <Label>primary with a secondary beside it: both large</Label>
          <div className="flex gap-3">
            <Button icon="pay">Pay now</Button>
            <Button variant="secondary" size="large" icon="cancelVote">Vote to cancel</Button>
          </div>
          <Label>CopyButton</Label>
          <CopyButton value={SAMPLE_HASH}>Copy link</CopyButton>
          <div className="flex gap-3">
            <Button block={false} variant="secondary" icon="retry">
              Inline
            </Button>
            <Button block={false} icon="newPoll">Inline primary</Button>
          </div>
        </Block>

        <Block title="Option rows — static states">
          <div role="radiogroup" aria-label="Static option states" className="flex flex-col gap-3">
            <Label>default</Label>
            <OptionRow label="Tagaytay" selected={false} onSelect={() => {}} tabbable />
            <Label>selected</Label>
            <OptionRow label="Baguio" selected onSelect={() => {}} />
            <Label>locked + proving</Label>
            <OptionRow label="La Union" selected locked proving />
            <Label>faded</Label>
            <OptionRow label="We stay on campus" selected={false} locked faded />
            <Label>done</Label>
            <OptionRow label="Yes" selected locked done />
          </div>
        </Block>

        <Block title="Vote flow — single choice (live, mock prover)">
          <VoteDemo kind="single" />
        </Block>

        <Block title="Vote flow — rating (live, mock prover)">
          <VoteDemo kind="rating" />
        </Block>

        <Block title="Rating & yes/no — static">
          <RatingRow label="Static rating" value={4} onSelect={() => {}} phase="done" />
          <RatingRow label="Proving rating" value={3} onSelect={() => {}} phase="proving" />
          <OptionGroup label="Yes/No idle" options={YES_NO_OPTIONS} value={null} onSelect={() => {}} />
          <OptionGroup label="Already answered" options={YES_NO_OPTIONS} value={null} onSelect={() => {}} disabled />
          <Notice tone="danger" title={copy.vote.alreadyAnswered}>
            {copy.vote.alreadyAnsweredBody}
          </Notice>
          <Notice tone="warning" title={copy.vote.notSent} />
        </Block>

        <Block title="Results">
          <Card className="flex flex-col gap-4">
            <p className="text-display">Yes</p>
            <ResultBar label="Yes" count={17} total={23} leading />
            <ResultBar label="No" count={6} total={23} />
            <TurnoutMeter answered={23} total={31} />
          </Card>
          <Card className="flex flex-col gap-3">
            <p className="text-body text-text-2">{copy.results.hiddenUntil("6:00 PM")}</p>
            <TurnoutMeter answered={20} total={31} />
          </Card>
          <Card className="flex flex-col gap-4">
            <p className="text-label text-text-2">Tie</p>
            {RATING_OPTIONS.map((o) => (
              <ResultBar key={o.value} label={o.label} count={[0, 2, 5, 5, 3][o.value - 1]!} total={15} leading={o.value === 3 || o.value === 4} />
            ))}
          </Card>
        </Block>

        <Block title="Status words">
          <div className="flex flex-wrap gap-4">
            <StatusPill status="draft" />
            <StatusPill status="didnt-open" />
            <StatusPill status="open" />
            <StatusPill status="closing-soon" />
            <StatusPill status="closed" />
          </div>
        </Block>

        <Block title="Banners & warnings">
          <AnonymityBanner />
          <AnonymityBanner>{copy.anonymity.bannerJoin}</AnonymityBanner>
          <SmallGroupWarning />
          <SmallGroupWarning
            variant="blocking"
            memberCount={6}
            minMembers={8}
            action={
              <Button variant="secondary" icon="invite">
                {copy.group.invite}
              </Button>
            }
          />
          <Notice tone="success" icon="verified" title={copy.join.joined} />
          <Notice title="Info notice">Plain informational card.</Notice>
        </Block>

        <Block title="Hash chip">
          <HashChip value={SAMPLE_HASH} label="Receipt" />
          <HashChip value={SAMPLE_HASH} label="Member list fingerprint" head={10} tail={8} />
        </Block>

        <Block title="List rows">
          <ListRow href={`/g/${MOCK_GROUP_IDS.upsining}`} title="Art Guild" meta={copy.members.count(31)} />
          <ListRow
            href="/p/poll_retreat"
            title="Where do we go for the retreat this term?"
            meta={formatClosing(NOW + 2 * 86_400_000, NOW)}
            trailing={<StatusPill status="open" />}
          />
          <Label>R10 poll card: status in the meta row, title full width</Label>
          <ListRow
            href="/p/poll_ga_rating"
            title="Rate the GA last Friday"
            status={<StatusPill status="closing-soon" />}
            meta={<span className="tabular">{formatClosing(NOW + 5 * 3_600_000, NOW)} · 16 of 31 answered</span>}
            trailing={null}
          />
          <ListRow
            href={`/g/${MOCK_GROUP_IDS.upsining}`}
            title="Art Guild"
            meta={copy.members.count(31)}
            trailing={
              <span className="flex shrink-0 items-center gap-2">
                <CountBadge count={2} label={copy.shell.openPollsBadge(2)} />
                <span className="text-caption text-text-3">{copy.group.adminTag}</span>
              </span>
            }
          />
          <ListRow
            title="Paolo Santos"
            meta="Joined Oct 2, 2026"
            trailing={
              <OverflowMenu
                label={copy.roster.options("Paolo Santos")}
                items={[{ label: copy.members.remove, icon: "removeMember", onSelect: () => {}, destructive: true }]}
              />
            }
          />
          <AddCard icon="newPoll" onClick={() => notify("Add")}>{copy.group.newPoll}</AddCard>
          <Label>Skeleton: nothing shows for 300 ms</Label>
          <SkeletonList count={2} />
        </Block>

        <Block title="Panel, Amount, SummaryList">
          <Panel title="Balance" action={<span className="text-caption text-text-2">2 tokens</span>}>
            <Amount value="1,250.5" unit="XLM" size="number" />
          </Panel>
          <Amount value="922,337,203,685.4775807" unit="XLM" size="number" />
          <Amount value="1,250.5" unit="XLM" size="heading" />
          <SummaryList items={SUMMARY} />
        </Block>

        <Block title="Status rows (L3 Opening, L4 Adding members)">
          <StatusRow state="running" title={copy.pollOpening.opening} body={copy.pollOpening.openingMeta} />
          <StatusRow state="running" title={copy.addingMembers.running(3)} body={copy.addingMembers.runningBody} />
          <StatusRow state="done" title={copy.addingMembers.done(3)} />
          <StatusRow
            state="failed"
            statusInBody
            title="Officer evaluation: Treasurer"
            body={<StatusPill status="didnt-open" />}
            action={
              <Button variant="secondary" block={false} icon="retry">
                {copy.pollOpening.retry}
              </Button>
            }
            trailing={
              <OverflowMenu
                label={copy.pollOpening.options("Officer evaluation: Treasurer")}
                items={[{ label: copy.pollOpening.discard, onSelect: () => {}, destructive: true }]}
              />
            }
          />
          <StatusRow
            state="failed"
            title={copy.addingMembers.failed(3)}
            body={copy.addingMembers.failedBody}
            action={
              <Button variant="secondary" block={false} icon="retry">
                {copy.addingMembers.retry}
              </Button>
            }
          />
        </Block>

        <Block title="Data table (L4 roster, L9 answers at ≥ lg)">
          <DataTable
            caption={copy.roster.listLabel}
            columns={MEMBER_COLUMNS}
            rows={DEMO_MEMBERS}
            rowKey={(m) => m.id}
            defaultSort={{ key: "name", direction: "ascending" }}
          />
          <DataTable
            caption={copy.verify.tableCaption}
            captionVisible
            mono
            limit={5}
            rows={RECEIPTS}
            rowKey={(r) => String(r.n)}
            columns={[
              { key: "n", header: copy.verify.colIndex, cell: (r) => r.n, width: "3rem" },
              { key: "receipt", header: copy.verify.colReceipt, cell: (r) => <HashChip value={r.hash} label={copy.verify.colReceipt} /> },
              { key: "answer", header: copy.verify.colAnswer, cell: (r) => <span className="font-sans">{r.answer}</span>, align: "end" },
            ]}
          />
        </Block>

        <Block title="Footer links (R14, compact/medium)">
          <FooterLinks settings />
        </Block>

        <Block title="Desktop shell pieces">
          <p className="text-caption text-text-3">
            The page header only shows through Screen&apos;s header band at ≥ lg inside a shell; previewed here directly. See
            any /g/… page at 1024 px+ for the sidebar.
          </p>
          <Card className="hidden lg:block">
            <ShellHeader
              back={{ href: `/g/${MOCK_GROUP_IDS.upsining}`, label: "Art Guild" }}
              title={copy.roster.title}
              context={`${copy.members.count(31)} · ${copy.members.rosterNote}`}
              actions={<Button icon="invite">{copy.group.invite}</Button>}
            />
          </Card>
          <FocusedTopBar className="relative rounded-lg border" />
        </Block>

        <Block title="Empty states">
          <EmptyState illustration="mark" title={copy.home.emptyTitle} body={copy.home.emptyBody} />
          <EmptyState
            illustration="poll"
            title={copy.group.noPollsTitle}
            body={copy.group.noPollsAdminBody}
            action={<Button variant="secondary" icon="newPoll">{copy.group.newPoll}</Button>}
          />
          {/* No hero: for screens that already spent their one illustration (L3). */}
          <EmptyState title={copy.hub.noPastTitle} body={copy.hub.noPastBody} />
        </Block>

        <Block title="Form controls">
          <TextField label="Group name" placeholder="Art Guild" counter="9/60" />
          <TextField label="With error" defaultValue="" error="Type a name for the group." />
          <TextArea label="Description" hint="Optional. Members see this on the invite." />
          <Stepper label="Minimum group size" value={min} onChange={setMin} min={5} max={500} unit="members" hint={copy.smallGroup.minSizeHelp} />
          <SegmentedControl
            label="Poll type"
            value={kind}
            onValueChange={setKind}
            options={[
              { value: "single", label: copy.poll.kindSingle, icon: "list" },
              { value: "yesno", label: copy.poll.kindYesNo, icon: "approve" },
              { value: "rating", label: copy.poll.kindRating, icon: "rating" },
            ]}
          />
          <Select
            label="Unit"
            value={unit}
            onValueChange={setUnit}
            options={[
              { value: "minutes", label: "Minutes" },
              { value: "hours", label: "Hours" },
              { value: "days", label: "Days", description: "24 hours each" },
            ]}
          />
          <Select label="Select off" value="hours" onValueChange={() => {}} options={[{ value: "hours", label: "Hours" }]} disabled />
          <ChoiceCards
            label="Your vote"
            value={choice}
            onValueChange={setChoice}
            options={[
              { value: "approve", label: "Approve", icon: "approve" },
              { value: "reject", label: "Reject", icon: "reject" },
            ]}
          />
          <ChoiceCards
            label="What to propose"
            value={type}
            onValueChange={setType}
            options={[
              { value: "pay", label: "A payment", description: "Send money from the treasury to one address.", icon: "pay" },
              { value: "settings", label: "New settings", description: "Change the rules of the treasury.", icon: "settingsChange" },
            ]}
          />
          <Switch checked={checked} onCheckedChange={setChecked} label={copy.poll.hideResults} description={copy.poll.hideResultsHelp} />
          <Switch checked={false} onCheckedChange={() => {}} label="Disabled switch" disabled />
        </Block>

        <Block title="Sheets & toast">
          <Button variant="secondary" icon="arrowUp" onClick={() => setSheetOpen(true)}>
            Open sheet
          </Button>
          <Sheet
            open={sheetOpen}
            onOpenChange={setSheetOpen}
            title="Example sheet"
            description="Bottom sheet below 768 px (drag it down), centred 480 px dialog above. Esc closes."
            footer={<Button icon="check" onClick={() => setSheetOpen(false)}>Done</Button>}
          >
            <div className="flex flex-col gap-4">
              {Array.from({ length: 12 }, (_, i) => (
                <p key={i} className="text-body text-text-2">Long content scrolls, and the footer stays.</p>
              ))}
            </div>
          </Sheet>
          <Sheet title="With a field" trigger={<Button variant="secondary" icon="edit">Open sheet with a field</Button>}>
            <TextField label="Name" defaultValue="Rent" />
          </Sheet>
          <ConfirmSheet
            trigger={<Button icon="pay">Confirm with a summary</Button>}
            onOpenChange={() => setFailed(false)}
            title="Pay now?"
            body="You cannot take this back."
            summary={SUMMARY}
            error={failed && "The network did not answer. Nothing was paid. Try again."}
            confirmLabel="Pay now"
            confirmIcon="pay"
            busyLabel="Paying…"
            onConfirm={async () => {
              setFailed(false);
              await new Promise((r) => setTimeout(r, 1500));
              setFailed(true);
              throw new Error("demo");
            }}
          />
          <ConfirmSheet
            trigger={<Button variant="destructive" icon="removeMember">{copy.members.remove}</Button>}
            title={copy.members.removeTitle("Paolo Santos")}
            body={copy.members.removeBody}
            confirmLabel={copy.members.removeConfirm}
            confirmIcon="removeMember"
            destructive
            onConfirm={async () => {
              await new Promise((r) => setTimeout(r, 600));
              notify(copy.members.removed("Paolo Santos"));
            }}
          />
          <Button variant="secondary" icon="info" onClick={() => notify(copy.group.inviteCopied)}>
            Show toast
          </Button>
          <Button variant="secondary" icon="success" onClick={() => notify.success(copy.vote.recorded)}>
            Show success toast
          </Button>
          <Button variant="secondary" icon="alert" onClick={() => notify.error(copy.common.copyFailed)}>
            Show error toast
          </Button>
          <Button variant="secondary" icon="undo" onClick={() => notify.undo("Treasury removed", () => notify("It is back."))}>
            Show undo toast
          </Button>
        </Block>
      </Screen>
      <PinnedFooter>
        <Button icon="proposePayment">Pinned primary</Button>
      </PinnedFooter>
    </>
  );
}

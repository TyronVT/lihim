"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  AppBar,
  Button,
  ConfirmSheet,
  EmptyState,
  FooterLinks,
  HIDE_IN_SHELL_LG,
  Icon,
  ListRow,
  Notice,
  OverflowMenu,
  Panel,
  PinnedFooter,
  Screen,
  Section,
  ShellHeader,
  SkeletonList,
  StatusPill,
  StatusRow,
  notify,
  useShell,
} from "@/components";
import { hasAnswered } from "@/lib/answered";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { PollClosingPassedError, repo, type Group, type Poll } from "@/lib/data";
import { useQuery } from "@/lib/data/hooks";
import { forgetLastGroup } from "@/lib/last-group";
import { pollDisplayStatus } from "@/lib/poll";
import { APP_HOME } from "@/lib/routes";
import { StaleLine, useLiveQuery } from "../../../_shell/live-query";
import { ClosingTime, Meta } from "../../../_shell/meta";
import { GroupSwitcher } from "./group-switcher";
import { InviteSheet } from "./invite-sheet";
import { GroupError, GroupNotFound } from "./states";

/** Re-read the poll list this often while a poll is still opening (P6; the tx usually lands in seconds). */
const OPENING_POLL_MS = 5_000;
/** Past results at first and for each "Show more", so the group below the list stays near. */
const PAST_PAGE = 5;

const groupHref = (id: string) => `/g/${encodeURIComponent(id)}`;

/**
 * L3 — group home, the hub: open polls, polls that are not open yet, past results, then the group
 * itself. Compact: switcher title and the primary in the PinnedFooter. Expanded: ShellHeader with
 * the actions, and the group in the right column.
 */
export function GroupHome({ groupId }: { groupId: string }) {
  const group = useQuery(() => repo.getGroup(groupId), [groupId]);
  const data = group.status === "success" ? group.data : null;

  return (
    <>
      <AppBar
        title={data ? <GroupSwitcher groupId={groupId} groupName={data.name} /> : copy.hub.title}
        backHref={APP_HOME}
        backLabel={copy.home.title}
        settings
      />
      {data ? (
        <HubScreen group={data} />
      ) : (
        <Screen width={group.status === "loading" ? "full" : "page"} header={<ShellHeader title={copy.hub.title} />}>
          {group.status === "loading" ? (
            <SkeletonList count={3} />
          ) : group.status === "error" ? (
            <GroupError error={group.error} groupId={groupId} onRetry={group.reload} />
          ) : (
            // getGroup resolves null for "not found" and "not a member" alike — one state for both.
            <GroupNotFound />
          )}
        </Screen>
      )}
    </>
  );
}

function HubScreen({ group }: { group: Group }) {
  const isAdmin = group.role === "admin";
  // No poll can open yet, so the thing to do is to invite members.
  const tooSmall = group.memberCount < group.minMembers;
  const polls = useLiveQuery(group.id, () => repo.listPolls(group.id));

  // P6: a new poll comes back as a pending draft and opens when its transaction lands.
  const opening =
    polls.status === "success" && polls.data.data.some((p) => p.status === "draft" && p.openState === "pending");
  const reloadPolls = polls.reload;
  const { refreshGroups } = useShell();
  useEffect(() => {
    if (!opening) return;
    const timer = window.setInterval(reloadPolls, OPENING_POLL_MS);
    return () => {
      window.clearInterval(timer);
      // Done opening (or leaving the page): the sidebar's open-poll badge may have changed.
      refreshGroups();
    };
  }, [opening, reloadPolls, refreshGroups]);

  const invite = (variant: "primary" | "secondary") => (
    <InviteSheet
      groupId={group.id}
      groupName={group.name}
      trigger={
        <Button variant={variant} icon="invite">
          {copy.group.invite}
        </Button>
      }
    />
  );
  const newPoll = (
    <Button asChild icon="newPoll">
      <Link href={`${groupHref(group.id)}/polls/new`}>{copy.group.newPoll}</Link>
    </Button>
  );

  return (
    <>
      <Screen
        width="full"
        withFooter={isAdmin}
        header={
          <ShellHeader
            title={group.name}
            context={isAdmin ? copy.group.adminContext : copy.hub.memberCaption(group.createdByName)}
            actions={
              isAdmin &&
              (tooSmall ? (
                invite("primary")
              ) : (
                <>
                  {invite("secondary")}
                  {newPoll}
                </>
              ))
            }
          />
        }
        rail={
          <>
            <GroupPanel group={group} tooSmall={tooSmall} />
            <FooterLinks />
          </>
        }
        railLabel={copy.hub.overviewLabel}
      >
        {polls.status === "loading" ? (
          <SkeletonList count={3} />
        ) : polls.status === "error" ? (
          <Notice
            tone="danger"
            title={copy.errors.generic}
            action={
              <Button icon="retry" variant="secondary" onClick={polls.reload}>
                {copy.common.retry}
              </Button>
            }
          />
        ) : (
          <div className="flex animate-fade-in flex-col gap-section">
            {polls.data.stale && <StaleLine query={polls.data} onRetry={polls.reload} />}
            <PollSections group={group} tooSmall={tooSmall} polls={polls.data.data} onChanged={polls.reload} />
          </div>
        )}
      </Screen>
      {isAdmin && <PinnedFooter>{tooSmall ? invite("primary") : newPoll}</PinnedFooter>}
    </>
  );
}

const panelRow = "flex min-h-14 w-full items-center gap-3 border-t border-border px-card py-2 text-left text-body text-text-1 first:border-t-0";
const panelLink = `${panelRow} pressable-row hover:bg-surface-raised`;

/** What the group is and what to do with it: members, invite link, smallest size, leave (P3). */
function GroupPanel({ group, tooSmall }: { group: Group; tooSmall: boolean }) {
  const [leaveOpen, setLeaveOpen] = useState(false);
  const isAdmin = group.role === "admin";
  return (
    <Panel title={copy.hub.overviewLabel} flush>
      {group.description && <p className="p-card text-body wrap-anywhere text-text-2">{group.description}</p>}
      <div className={cn(group.description && "border-t border-border")}>
        {isAdmin ? (
          <Link href={`${groupHref(group.id)}/members`} className={panelLink}>
            <Icon icon="members" className="shrink-0 text-text-2" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-medium tabular">{copy.members.count(group.memberCount)}</span>
              <span className="text-caption text-text-2">{copy.hub.adminCaption}</span>
            </span>
            <Icon icon="chevronRight" className="shrink-0 text-text-3" />
          </Link>
        ) : (
          <div className={panelRow}>
            <Icon icon="members" className="shrink-0 text-text-2" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-medium tabular">{copy.members.count(group.memberCount)}</span>
              {/* At ≥ lg the page header says it. */}
              <span className={cn("text-caption wrap-anywhere text-text-2", HIDE_IN_SHELL_LG)}>{copy.hub.memberCaption(group.createdByName)}</span>
            </span>
          </div>
        )}
        {isAdmin && !tooSmall && (
          <InviteSheet
            groupId={group.id}
            groupName={group.name}
            trigger={
              // At ≥ lg the button is in the page header.
              <button type="button" className={cn(panelLink, HIDE_IN_SHELL_LG)}>
                <Icon icon="invite" className="shrink-0 text-text-2" />
                <span className="flex-1 font-medium">{copy.group.invite}</span>
                <Icon icon="chevronRight" className="shrink-0 text-text-3" />
              </button>
            }
          />
        )}
        {!(isAdmin && tooSmall) && (
          <div className={panelRow}>
            <Icon icon="poll" className="shrink-0 text-text-2" />
            <span className="min-w-0 flex-1 text-label text-text-2 tabular">{copy.hub.minSize(group.minMembers)}</span>
          </div>
        )}
        {!isAdmin && (
          <button type="button" onClick={() => setLeaveOpen(true)} className={cn(panelLink, "text-danger")}>
            <Icon icon="leave" className="shrink-0" />
            {copy.leaveGroup.menuItem}
          </button>
        )}
      </div>
      {!isAdmin && <LeaveGroupSheet group={group} open={leaveOpen} onOpenChange={setLeaveOpen} />}
    </Panel>
  );
}

function PollSections({
  group,
  tooSmall,
  polls,
  onChanged,
}: {
  group: Group;
  tooSmall: boolean;
  polls: Poll[];
  onChanged: () => void;
}) {
  const [pastLimit, setPastLimit] = useState(PAST_PAGE);
  const isAdmin = group.role === "admin";
  // Status is derived with Date.now(); safe here because poll data only arrives client-side.
  const withStatus = polls.map((poll) => ({ poll, status: pollDisplayStatus(poll) }));
  const open = withStatus
    .filter((x) => x.status === "open" || x.status === "closing-soon")
    .map((x) => x.poll)
    .sort((a, b) => a.closesAt.localeCompare(b.closesAt));
  const past = withStatus
    .filter((x) => x.status === "closed")
    .map((x) => x.poll)
    .sort((a, b) => b.closesAt.localeCompare(a.closesAt));
  const drafts = isAdmin ? polls.filter((p) => p.status === "draft") : [];

  return (
    <>
      <Section title={copy.group.openPolls}>
        {open.length === 0 ? (
          // The button is the primary of the screen, so the card has none.
          <EmptyState
            title={past.length > 0 ? copy.hub.noOpenTitle : copy.group.noPollsTitle}
            body={
              tooSmall && isAdmin
                ? copy.smallGroup.blockedBody(group.minMembers, group.memberCount)
                : isAdmin
                  ? copy.group.noPollsAdminBody
                  : copy.group.noPollsBody
            }
          />
        ) : (
          // Already answered on this device → straight to results (device-local memory only).
          <PollList polls={open} href={(p) => `/p/${encodeURIComponent(p.id)}${hasAnswered(p.id) ? "/results" : ""}`} />
        )}
      </Section>

      {drafts.length > 0 && (
        <Section title={copy.pollOpening.sectionTitle}>
          <ul className="flex flex-col gap-card-gap">
            {drafts.map((poll) => (
              <li key={poll.id}>
                <OpeningRow poll={poll} onChanged={onChanged} />
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title={copy.group.pastResults}>
        {past.length === 0 ? (
          <p className="text-body text-text-2">{copy.hub.noPastBody}</p>
        ) : (
          <>
            <PollList polls={past.slice(0, pastLimit)} href={(p) => `/p/${encodeURIComponent(p.id)}/results`} />
            {past.length > pastLimit && (
              <Button variant="secondary" icon="chevronDown" onClick={() => setPastLimit((n) => n + PAST_PAGE)}>
                {copy.hub.showMore(Math.min(PAST_PAGE, past.length - pastLimit))}
              </Button>
            )}
          </>
        )}
      </Section>
    </>
  );
}

/** R10 poll card: the question, then the closing time and the turnout. */
function PollList({ polls, href }: { polls: Poll[]; href: (p: Poll) => string }) {
  return (
    <ul className="flex flex-col gap-card-gap">
      {polls.map((poll) => (
        <li key={poll.id}>
          <ListRow
            href={href(poll)}
            title={poll.title}
            meta={
              <Meta>
                <ClosingTime poll={poll} />
                {/* Turnout only — safe to show live; never who answered. */}
                {copy.hub.cardTurnout(poll.votersCount, poll.frozenSize)}
              </Meta>
            }
          />
        </li>
      ))}
    </ul>
  );
}

/**
 * P6 row (admin only): a poll whose create transaction is in flight ("Opening…", indeterminate
 * line) or failed ("Did not open" + "Try again", ⋯ → "Discard"). Never "Draft".
 */
function OpeningRow({ poll, onChanged }: { poll: Poll; onChanged: () => void }) {
  const [retrying, setRetrying] = useState(false);
  const [closingPassed, setClosingPassed] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [discardFailed, setDiscardFailed] = useState(false);
  const failed = poll.openState === "failed";

  const retry = async () => {
    setRetrying(true);
    try {
      await repo.retryPoll(poll.id);
    } catch (e) {
      if (e instanceof PollClosingPassedError) setClosingPassed(true);
      else notify.error(copy.pollOpening.retryFailed);
      return;
    } finally {
      setRetrying(false);
    }
    onChanged();
  };

  const discard = async () => {
    try {
      await repo.discardPoll(poll.id);
    } catch (e) {
      setDiscardFailed(true);
      throw e; // keeps the confirm open
    }
    notify.success(copy.pollOpening.discarded);
    onChanged();
  };

  const title = poll.title;
  const body = (
    <Meta>
      {failed ? <StatusPill status="didnt-open" /> : copy.pollOpening.opening}
      {failed ? (closingPassed ? copy.pollOpening.closingPassed : copy.pollOpening.didntOpenMeta) : copy.pollOpening.openingMeta}
    </Meta>
  );

  if (!failed) return <StatusRow state="running" title={title} body={body} />;

  return (
    <>
      <StatusRow
        state="failed"
        statusInBody
        title={title}
        body={body}
        action={
          !closingPassed && (
            <Button icon="retry" variant="secondary" block={false} onClick={retry} loading={retrying} loadingLabel={copy.pollOpening.retrying}>
              {copy.pollOpening.retry}
            </Button>
          )
        }
        trailing={
          <OverflowMenu
            label={copy.pollOpening.options(poll.title)}
            items={[{ label: copy.pollOpening.discard, icon: "reject", onSelect: () => setDiscardOpen(true), destructive: true }]}
          />
        }
      />
      <ConfirmSheet
        open={discardOpen}
        onOpenChange={(next) => {
          setDiscardOpen(next);
          setDiscardFailed(false);
        }}
        title={copy.pollOpening.discardTitle}
        body={copy.pollOpening.discardBody}
        error={discardFailed && copy.errors.generic}
        confirmLabel={copy.pollOpening.discardConfirm}
        confirmIcon="reject"
        busyLabel={copy.pollOpening.discarding}
        destructive
        onConfirm={discard}
      />
    </>
  );
}

/**
 * P3 "Leave group" (members only). Off-chain like removal (D5): their leaf stays, answers stay
 * counted and anonymous, so the copy promises nothing more. Rejoining needs a new invite.
 */
function LeaveGroupSheet({ group, open, onOpenChange }: { group: Group; open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const { refreshGroups } = useShell();
  const [failed, setFailed] = useState(false);

  const leave = async () => {
    try {
      await repo.leaveGroup(group.id);
    } catch (e) {
      setFailed(true);
      throw e; // keeps the confirm open
    }
    notify.success(copy.leaveGroup.left(group.name));
    forgetLastGroup(group.id);
    refreshGroups();
    router.replace(APP_HOME);
  };

  return (
    <ConfirmSheet
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        setFailed(false);
      }}
      title={copy.leaveGroup.title(group.name)}
      body={copy.leaveGroup.body}
      error={failed && copy.leaveGroup.failed}
      confirmLabel={copy.leaveGroup.confirm}
      confirmIcon="leave"
      busyLabel={copy.leaveGroup.leaving}
      destructive
      onConfirm={leave}
    />
  );
}

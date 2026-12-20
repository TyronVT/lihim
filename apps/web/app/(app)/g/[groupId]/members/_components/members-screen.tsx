"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AppBar,
  Button,
  ConfirmSheet,
  DataTable,
  HIDE_IN_SHELL_LG,
  Icon,
  OverflowMenu,
  PinnedFooter,
  SHOW_IN_SHELL_LG,
  Screen,
  ShellHeader,
  SkeletonList,
  StatusRow,
  TextField,
  notify,
  type DataTableColumn,
  type SortState,
} from "@/components";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { repo, type Group, type Member } from "@/lib/data";
import { useQuery } from "@/lib/data/hooks";
import { formatDate } from "@/lib/format";
import { SKELETON_NOW } from "@/lib/skeleton-now";
import { Meta } from "../../../../_shell/meta";
import { InviteSheet } from "../../_components/invite-sheet";
import { AdminOnly, GroupError, GroupNotFound, MembersLoading } from "../../_components/states";

const LOCALE = "en-PH";
/** Rows at first, and for each "Show more". */
const PAGE = 50;
/** As long as a row needs to go (duration-exit). */
const EXIT_MS = 140;

/** L4 — admin-only roster: names + joined dates, no avatars. Rows on compact, a sortable table at ≥ lg. */
export function MembersScreen({ groupId }: { groupId: string }) {
  const group = useQuery(() => repo.getGroup(groupId), [groupId]);
  if (group.status === "loading") return <MembersLoading groupId={groupId} />;
  const loaded = group.status === "success" ? group.data : null;
  const admin = loaded?.role === "admin" ? loaded : null;
  const backHref = `/g/${encodeURIComponent(groupId)}`;

  const note = admin && (
    <Meta>
      {copy.members.count(admin.memberCount)}
      {copy.members.rosterNote}
    </Meta>
  );

  // THE primary: in the PinnedFooter on compact/medium, in the ShellHeader at ≥ lg.
  const primary = admin && (
    <InviteSheet
      groupId={groupId}
      groupName={admin.name}
      trigger={
        <Button icon="invite">
          {copy.group.invite}
        </Button>
      }
    />
  );

  return (
    <>
      <AppBar title={copy.roster.title} backHref={backHref} settings />
      <Screen
        withFooter={admin !== null}
        header={
          <ShellHeader
            back={{ href: backHref, label: loaded?.name ?? copy.common.back }}
            title={copy.roster.title}
            context={note}
            actions={primary}
          />
        }
      >
        {group.status === "error" ? (
          <GroupError error={group.error} groupId={groupId} onRetry={group.reload} />
        ) : !group.data ? (
          <GroupNotFound />
        ) : group.data.role !== "admin" ? (
          <AdminOnly groupId={groupId} />
        ) : (
          <>
            <div className={cn("text-label text-text-2", HIDE_IN_SHELL_LG)}>{note}</div>
            <Roster group={group.data} onChanged={group.reload} />
          </>
        )}
      </Screen>
      {primary && <PinnedFooter>{primary}</PinnedFooter>}
    </>
  );
}

function Roster({ group, onChanged }: { group: Group; onChanged: () => void }) {
  const members = useQuery(() => repo.getMembers(group.id, { includeRemoved: true }), [group.id]);
  const [filter, setFilter] = useState("");
  const [showRemoved, setShowRemoved] = useState(false);
  // Target outlives `confirmOpen` so the sheet title doesn't blank out during its close animation.
  const [target, setTarget] = useState<Member | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [removeFailed, setRemoveFailed] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const removedId = useId();

  const reloadMembers = members.reload;
  const onAdded = useCallback(() => {
    reloadMembers();
    onChanged();
  }, [reloadMembers, onChanged]);

  // Spec §3: "/" focuses the member search (not while typing, or while a dialog is open).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      const el = e.target instanceof HTMLElement ? e.target : null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      if (!searchRef.current) return;
      e.preventDefault();
      searchRef.current.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const { active, removed } = useMemo(() => {
    if (members.status !== "success") return { active: [], removed: [] };
    const q = filter.trim().toLocaleLowerCase(LOCALE);
    const match = (m: Member) => !q || m.displayName.toLocaleLowerCase(LOCALE).includes(q);
    return {
      active: members.data.filter((m) => m.status === "active" && match(m)),
      removed: members.data.filter((m) => m.status === "removed" && match(m)),
    };
  }, [members.status, members.data, filter]);

  const removedTotal = members.status === "success" ? members.data.filter((m) => m.status === "removed").length : 0;

  const askRemove = (m: Member) => {
    setTarget(m);
    setConfirmOpen(true);
  };

  const remove = async () => {
    const removing = target;
    if (!removing) return;
    try {
      // D5 (MVP): removal is OFF-CHAIN only — the member row is deactivated, their invites and
      // reminders stop, and they're left out of polls opened from now on. On-chain leaf removal
      // needs the member's commitment, which only the member knows, so it waits for a later
      // "member leaves / re-key group" feature. Polls already open keep their frozen member set.
      // TODO(M0): decide how "left out of future polls" is enforced before re-keying exists
      // (the on-chain group root still contains their leaf).
      await repo.removeMember(group.id, removing.id);
    } catch (e) {
      setRemoveFailed(true);
      throw e; // keeps the confirm sheet open
    }
    notify.success(copy.members.removed(removing.displayName));
    members.reload();
    onChanged();
  };

  return (
    <>
      <AddingMembers groupId={group.id} onAdded={onAdded} />

      {members.status === "loading" ? (
        <SkeletonList count={5} className={SKELETON_NOW} />
      ) : members.status === "error" ? (
        <GroupError error={members.error} groupId={group.id} onRetry={members.reload} />
      ) : (
        <div className="flex animate-fade-in flex-col gap-4">
          <TextField
            ref={searchRef}
            label={copy.roster.filterLabel}
            placeholder={copy.roster.filterPlaceholder}
            type="search"
            autoComplete="off"
            aria-keyshortcuts="/"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="lg:[&_input]:pr-12"
            end={
              <kbd className="hidden h-6 min-w-6 items-center justify-center rounded-xs border border-border px-1.5 font-mono text-caption text-text-3 lg:inline-flex">
                {copy.roster.searchKey}
              </kbd>
            }
          />
          <p role="status" className={active.length === 0 ? "py-3 text-body text-text-2" : "sr-only"}>
            {active.length === 0 ? copy.roster.noMatch : filter.trim() && copy.members.count(active.length)}
          </p>
          {active.length > 0 && <MemberList members={active} label={copy.roster.listLabel} onRemove={askRemove} />}
        </div>
      )}

      {removedTotal > 0 && (
        <section className="flex flex-col gap-2">
          <h2>
            <button
              type="button"
              aria-expanded={showRemoved}
              aria-controls={removedId}
              onClick={() => setShowRemoved((v) => !v)}
              className="-mx-2 flex min-h-12 w-[calc(100%+16px)] items-center justify-between gap-3 rounded-md px-2 text-left text-heading text-text-1 pressable-row hover:bg-surface"
            >
              {copy.roster.removedSection(removedTotal)}
              <Icon
                icon="chevronDown"
                className={cn("shrink-0 text-text-2 transition-transform duration-appear ease-appear", showRemoved && "rotate-180")}
              />
            </button>
          </h2>
          <div
            id={removedId}
            inert={!showRemoved}
            className={cn(
              "grid transition-[grid-template-rows,opacity]",
              showRemoved ? "grid-rows-[1fr] duration-appear ease-appear" : "grid-rows-[0fr] opacity-0 duration-exit ease-exit",
            )}
          >
            <div className="min-h-0 overflow-hidden">
              {removed.length === 0 ? (
                <p className="py-3 text-body text-text-2">{copy.roster.noMatch}</p>
              ) : (
                <MemberList members={removed} label={copy.roster.removedListLabel} />
              )}
            </div>
          </div>
        </section>
      )}

      <ConfirmSheet
        open={confirmOpen}
        onOpenChange={(next) => {
          setConfirmOpen(next);
          setRemoveFailed(false);
        }}
        title={target ? copy.members.removeTitle(target.displayName) : copy.members.remove}
        body={copy.members.removeBody}
        error={removeFailed && copy.roster.removeFailed}
        confirmLabel={copy.members.removeConfirm}
        confirmIcon="removeMember"
        busyLabel={copy.members.removing}
        destructive
        onConfirm={remove}
      />
    </>
  );
}

/**
 * R6 / S6: new members' commitments wait in a queue until the admin signs `add_members`, which
 * runs whenever the admin opens the roster. Running shows a status row, done is a toast, and a
 * failure stays on screen with "Try again" (new members can't answer new polls until it works).
 */
function AddingMembers({ groupId, onAdded }: { groupId: string; onAdded: () => void }) {
  const [state, setState] = useState<{ kind: "idle" } | { kind: "running" | "leaving" | "failed"; count: number }>({ kind: "idle" });
  const onAddedRef = useRef(onAdded);
  useEffect(() => {
    onAddedRef.current = onAdded;
  });

  const run = useCallback(
    async (count: number) => {
      setState({ kind: "running", count });
      try {
        const added = await repo.addPendingMembers(groupId);
        setState({ kind: "leaving", count });
        setTimeout(() => setState((s) => (s.kind === "leaving" ? { kind: "idle" } : s)), EXIT_MS);
        if (added > 0) {
          notify.success(copy.addingMembers.done(added));
          onAddedRef.current();
        }
      } catch (e) {
        console.warn("[lihim/members] adding queued members failed:", e);
        setState({ kind: "failed", count });
      }
    },
    [groupId],
  );

  useEffect(() => {
    let live = true;
    repo.countPendingMembers(groupId).then(
      (n) => {
        if (live && n > 0) void run(n);
      },
      (e: unknown) => {
        // Can't tell how many are queued: still try, quietly (the queue keeps them for next time).
        console.warn("[lihim/members] counting queued members failed:", e);
        repo.addPendingMembers(groupId).then(
          (added) => {
            if (live && added > 0) onAddedRef.current();
          },
          (err: unknown) => console.warn("[lihim/members] adding queued members failed:", err),
        );
      },
    );
    return () => {
      live = false;
    };
  }, [groupId, run]);

  if (state.kind === "running" || state.kind === "leaving") {
    const leaving = state.kind === "leaving";
    return (
      <div
        className={cn(
          "grid grid-rows-[1fr] transition-[grid-template-rows,margin,opacity] duration-exit ease-exit",
          leaving && "-mb-section grid-rows-[0fr] opacity-0",
        )}
      >
        <div className={cn("min-h-0", leaving && "overflow-hidden")}>
          <StatusRow state="running" title={copy.addingMembers.running(state.count)} body={copy.addingMembers.runningBody} />
        </div>
      </div>
    );
  }
  if (state.kind === "failed")
    return (
      <StatusRow
        state="failed"
        title={copy.addingMembers.failed(state.count)}
        body={copy.addingMembers.failedBody}
        action={
          <Button icon="retry" variant="secondary" block={false} onClick={() => void run(state.count)}>
            {copy.addingMembers.retry}
          </Button>
        }
      />
    );
  return null;
}

/**
 * Rows below lg, a table at ≥ lg in the shell (spec §3 "Lists"). `onRemove` omitted = removed
 * members. The table sorts by name or joined date, and it sorts all members, not only the rows that show.
 */
function MemberList({ members, label, onRemove }: { members: Member[]; label: string; onRemove?: (m: Member) => void }) {
  const [limit, setLimit] = useState(PAGE);
  const [sort, setSort] = useState<SortState | null>(null);
  const removed = !onRemove;
  const menu = (m: Member, className?: string) =>
    onRemove &&
    !m.isAdmin && (
      <OverflowMenu
        label={copy.roster.options(m.displayName)}
        items={[{ label: copy.members.remove, icon: "removeMember", onSelect: () => onRemove(m), destructive: true }]}
        className={className}
      />
    );

  const columns: DataTableColumn<Member>[] = [
    {
      key: "name",
      header: copy.roster.colName,
      cell: (m) => (
        <>
          <span className="wrap-anywhere">{m.displayName}</span>
          {m.isAdmin && <span className="ml-2 text-label text-text-2">{copy.roster.adminTag}</span>}
        </>
      ),
      sortValue: (m) => m.displayName.toLocaleLowerCase(LOCALE),
    },
    {
      key: "joined",
      header: copy.roster.colJoined,
      cell: (m) => <span className="text-text-2 tabular">{formatDate(m.joinedAt)}</span>,
      sortValue: (m) => m.joinedAt,
      width: "32%",
    },
  ];
  if (!removed)
    columns.push({
      key: "actions",
      header: copy.roster.colActions,
      headerHidden: true,
      align: "end",
      width: "5rem",
      cell: (m) => menu(m, "text-text-3 group-hover/row:text-text-1"),
    });

  const sorted = useMemo(() => {
    if (!sort) return members;
    const by = (m: Member) => (sort.key === "name" ? m.displayName.toLocaleLowerCase(LOCALE) : m.joinedAt);
    const dir = sort.direction === "ascending" ? 1 : -1;
    return members.slice().sort((a, b) => by(a).localeCompare(by(b), LOCALE) * dir);
  }, [members, sort]);
  const rows = sorted.slice(0, limit);
  const more = Math.min(PAGE, members.length - rows.length);

  return (
    <div className="flex flex-col gap-3">
      <ul
        aria-label={label}
        className={cn("divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface shadow-raised", HIDE_IN_SHELL_LG)}
      >
        {rows.map((m) => (
          <li key={m.id} className="flex min-h-14 items-center gap-3 py-2 pr-1 pl-4">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className={cn("text-body wrap-anywhere", removed ? "text-text-2" : "text-text-1")}>{m.displayName}</span>
              <Meta className="text-caption text-text-2">
                {copy.members.joined(formatDate(m.joinedAt))}
                {m.isAdmin && copy.roster.adminTag}
              </Meta>
            </div>
            {menu(m)}
          </li>
        ))}
      </ul>
      <div className={SHOW_IN_SHELL_LG}>
        <DataTable columns={columns} rows={rows} rowKey={(m) => m.id} caption={label} sort={sort} onSortChange={setSort} />
      </div>
      {more > 0 && (
        <Button variant="secondary" icon="chevronDown" onClick={() => setLimit((n) => n + PAGE)}>
          {copy.roster.showMore(more)}
        </Button>
      )}
    </div>
  );
}

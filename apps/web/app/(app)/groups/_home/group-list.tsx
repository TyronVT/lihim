"use client";

import { AddCard, Button, EmptyState, ListRow, Notice, SkeletonList } from "@/components";
import { Link } from "@/components/link";
import { copy } from "@/lib/copy";
import { repo, type GroupSummary } from "@/lib/data";
import { useQuery } from "@/lib/data/hooks";
import { SKELETON_NOW } from "@/lib/skeleton-now";
import { Meta } from "../../_shell/meta";

/** Home (compact/medium): the viewer's groups and "Create group" after the last one, or the empty state. */
export function GroupList() {
  const groups = useQuery(() => repo.listMyGroups(), []);

  if (groups.status === "loading") return <SkeletonList count={3} className={SKELETON_NOW} />;
  if (groups.status === "error")
    return (
      <Notice
        tone="danger"
        title={copy.errors.generic}
        action={
          <Button icon="retry" variant="secondary" onClick={groups.reload}>
            {copy.common.retry}
          </Button>
        }
      />
    );

  if (groups.data.length === 0) return <NoGroups />;

  return (
    <ul aria-label={copy.home.title} className="flex animate-fade-in flex-col gap-card-gap">
      {groups.data.map((g) => (
        <li key={g.id}>
          <ListRow href={`/g/${encodeURIComponent(g.id)}`} title={g.name} meta={<GroupMeta group={g} />} />
        </li>
      ))}
      <li>
        <AddCard icon="createGroup" href="/groups/new">
          {copy.group.create}
        </AddCard>
      </li>
    </ul>
  );
}

/** "2 open polls · 31 members · Admin" */
export function GroupMeta({ group: g }: { group: GroupSummary }) {
  return (
    <Meta>
      {g.openPollsCount > 0 && <span className="font-medium text-text-1">{copy.group.openPollsCount(g.openPollsCount)}</span>}
      {copy.members.count(g.memberCount)}
      {g.role === "admin" && copy.group.adminTag}
    </Meta>
  );
}

export function NoGroups() {
  return (
    <EmptyState
      illustration="group"
      title={copy.home.emptyTitle}
      body={copy.home.emptyBody}
      action={
        <Button icon="createGroup" asChild>
          <Link href="/groups/new">{copy.group.create}</Link>
        </Button>
      }
    />
  );
}

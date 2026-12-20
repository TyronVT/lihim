"use client";

import { AppBar, Button, EmptyState, Notice, Screen, ShellHeader, SkeletonList, type ScreenWidth } from "@/components";
import { Link } from "@/components/link";
import { copy } from "@/lib/copy";
import { ForbiddenError, NotFoundError } from "@/lib/data";
import { APP_HOME } from "@/lib/routes";
import { SKELETON_NOW } from "@/lib/skeleton-now";

/** L3 while it opens: from loading.tsx, and then while the group is read. */
export function GroupLoading() {
  return (
    <>
      <AppBar title={copy.hub.title} backHref={APP_HOME} backLabel={copy.home.title} settings />
      <Screen width="full" header={<ShellHeader title={copy.hub.title} />}>
        <SkeletonList count={3} className={SKELETON_NOW} />
      </Screen>
    </>
  );
}

/** The same for a page of the group (L4, L5). */
function GroupPageLoading({ groupId, title, width, rows }: { groupId: string; title: string; width?: ScreenWidth; rows: number }) {
  const backHref = `/g/${encodeURIComponent(groupId)}`;
  return (
    <>
      <AppBar title={title} backHref={backHref} settings />
      <Screen width={width} header={<ShellHeader back={{ href: backHref, label: copy.common.back }} title={title} />}>
        <SkeletonList count={rows} className={SKELETON_NOW} />
      </Screen>
    </>
  );
}

export function MembersLoading({ groupId }: { groupId: string }) {
  return <GroupPageLoading groupId={groupId} title={copy.roster.title} rows={5} />;
}

export function NewPollLoading({ groupId }: { groupId: string }) {
  return <GroupPageLoading groupId={groupId} title={copy.newPoll.title} width="full" rows={4} />;
}

/** Group missing, or the viewer isn't in it. No hint about which (membership is private). */
export function GroupNotFound() {
  return (
    <EmptyState
      illustration="mark"
      title={copy.hub.notFoundTitle}
      body={copy.hub.notFoundBody}
      action={
        <Button icon="groups" asChild variant="secondary">
          <Link href={APP_HOME}>{copy.hub.home}</Link>
        </Button>
      }
    />
  );
}

/** Shown on admin-only screens (L4, L5) to regular members. */
export function AdminOnly({ groupId }: { groupId: string }) {
  return (
    <Notice
      tone="info"
      icon="anonymous"
      title={copy.errors.adminOnly}
      action={
        <Button icon="arrowLeft" asChild variant="secondary">
          <Link href={`/g/${encodeURIComponent(groupId)}`}>{copy.common.back}</Link>
        </Button>
      }
    />
  );
}

/** Branches a failed read into the right state. */
export function GroupError({ error, groupId, onRetry }: { error: unknown; groupId: string; onRetry: () => void }) {
  if (error instanceof NotFoundError) return <GroupNotFound />;
  if (error instanceof ForbiddenError) return <AdminOnly groupId={groupId} />;
  return (
    <Notice
      tone="danger"
      title={copy.errors.generic}
      action={
        <Button icon="retry" variant="secondary" onClick={onRetry}>
          {copy.common.retry}
        </Button>
      }
    />
  );
}

"use client";

import Link from "next/link";
import { AppBar, Button, EmptyState, HIDE_IN_SHELL_LG, Notice, Screen, ShellHeader, Skeleton, type ScreenWidth } from "@/components";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { APP_HOME } from "@/lib/routes";

const BACK = { href: APP_HOME, label: copy.home.title };

/**
 * Static placeholder shaped like the question + options, so the layout doesn't jump. At ≥ lg the
 * question is in the header band.
 */
export function PollLoading({ title, width }: { title?: string; width?: ScreenWidth }) {
  return (
    <>
      <AppBar title={title} backHref={BACK.href} backLabel={BACK.label} settings />
      <Screen
        width={width}
        header={
          <div aria-hidden className="flex flex-col gap-2">
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-5 w-28" />
          </div>
        }
      >
        <span role="status" className="sr-only">
          {copy.common.loading}
        </span>
        <div aria-hidden className={cn("flex flex-col gap-2", HIDE_IN_SHELL_LG)}>
          <Skeleton className="h-16" />
          <Skeleton className="h-5 w-28" />
        </div>
        <div aria-hidden className="flex flex-col gap-3">
          <Skeleton className="h-14 rounded-md" />
          <Skeleton className="h-14 rounded-md" />
          <Skeleton className="h-14 rounded-md" />
        </div>
      </Screen>
    </>
  );
}

/** Not found or not a member — deliberately the same message so it doesn't confirm membership. */
export function PollNotFound() {
  return (
    <>
      <AppBar title={copy.poll.title} backHref={BACK.href} backLabel={BACK.label} settings />
      <Screen header={<ShellHeader back={BACK} title={copy.poll.title} />}>
        <EmptyState
          illustration="mark"
          title={copy.errors.notFound}
          body={copy.vote.notFoundBody}
          action={
            <Button icon="groups" asChild variant="secondary">
              <Link href={APP_HOME}>{copy.home.title}</Link>
            </Button>
          }
        />
      </Screen>
    </>
  );
}

export function PollLoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <>
      <AppBar title={copy.poll.title} backHref={BACK.href} backLabel={BACK.label} settings />
      <Screen header={<ShellHeader back={BACK} title={copy.poll.title} />}>
        <Notice
          tone="danger"
          title={copy.errors.generic}
          action={
            <Button icon="retry" variant="secondary" onClick={onRetry}>
              {copy.common.retry}
            </Button>
          }
        />
      </Screen>
    </>
  );
}

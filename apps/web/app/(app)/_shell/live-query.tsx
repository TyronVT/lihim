"use client";

import { useRef } from "react";
import { Button, Icon } from "@/components";
import { copy } from "@/lib/copy";
import { ForbiddenError, NotFoundError } from "@/lib/data";
import { useQuery } from "@/lib/data/hooks";
import { formatTime } from "@/lib/format";

interface Live<T> {
  key: string;
  data: T;
  /** When `data` was read. */
  at: number;
  /** The last reload failed, so `data` can be old. */
  stale: boolean;
}

/**
 * useQuery for a screen that reloads by itself: a reload that fails keeps the last good data and
 * marks it as stale, so the page does not become an error. `key` is the id of what it reads.
 */
export function useLiveQuery<T>(key: string, fn: () => Promise<T>) {
  const last = useRef<Live<T> | null>(null);
  return useQuery<Live<T>>(async () => {
    try {
      const data = await fn();
      last.current = { key, data, at: Date.now(), stale: false };
      return last.current;
    } catch (e) {
      const good = last.current;
      // No access, or gone: the old content must not stay.
      if (!good || good.key !== key || e instanceof ForbiddenError || e instanceof NotFoundError) throw e;
      return { ...good, stale: true };
    }
  }, [key]);
}

/** One quiet line above old content, with the way to get the new content. */
export function StaleLine({ query, onRetry }: { query: { at: number; stale: boolean }; onRetry: () => void }) {
  return (
    <div role="status" className="empty:hidden">
      {query.stale && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-md border border-border bg-surface py-2 pr-2 pl-4">
          <p className="flex min-w-0 items-start gap-2 text-label text-text-1">
            <Icon icon="warning" className="shrink-0 text-warning" />
            {copy.errors.stale(formatTime(query.at))}
          </p>
          <Button variant="ghost" icon="retry" block={false} onClick={onRetry}>
            {copy.common.retry}
          </Button>
        </div>
      )}
    </div>
  );
}

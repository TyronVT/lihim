import { copy } from "@/lib/copy";
import { cn } from "@/lib/cn";
import { formatCount } from "@/lib/format";
import type { PollPillStatus } from "@/lib/poll";
import { Icon, type IconName } from "./icons";

export interface CountBadgeProps {
  count: number;
  /** Accessible words for the number, e.g. copy.shell.openPollsBadge(2) → "2 open polls". */
  label: string;
  /** Show `label` itself ("2 open polls", Home rows) instead of the bare number (sidebar). */
  words?: boolean;
  className?: string;
}

/** A quiet count (open polls on Home rows and the sidebar). Plain text, no shape around it. */
export function CountBadge({ count, label, words, className }: CountBadgeProps) {
  return (
    <span className={cn("shrink-0 text-caption font-medium text-text-2 tabular", className)}>
      {words ? (
        label
      ) : (
        <>
          <span aria-hidden>{formatCount(count)}</span>
          <span className="sr-only">{label}</span>
        </>
      )}
    </span>
  );
}

// A normal state is a plain grey word. Only an exception gets an icon and a tone.
const STATUS: Record<PollPillStatus, { label: string; className?: string; icon?: IconName }> = {
  // P6: a draft is a poll whose create transaction is in flight — "Opening…", never "Draft".
  draft: { label: copy.status.draft },
  "didnt-open": { label: copy.status.didntOpen, className: "text-danger", icon: "alert" },
  open: { label: copy.status.open },
  "closing-soon": { label: copy.status.closingSoon, className: "text-warning", icon: "closing" },
  closed: { label: copy.status.closed },
};

export interface StatusPillProps {
  /** Use `pollDisplayStatus(poll)` from lib/poll.ts (closing-soon, and "didnt-open" for failed drafts). */
  status: PollPillStatus;
  className?: string;
}

/**
 * The status of a poll as a word. Opening…, Open and Closed are plain grey; "Closes soon" and
 * "Did not open" have an icon and a tone. No outline (the name is from before that rule).
 */
export function StatusPill({ status, className }: StatusPillProps) {
  const s = STATUS[status];
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 text-caption font-medium text-text-2", s.className, className)}>
      {s.icon && <Icon icon={s.icon} size={16} />}
      {s.label}
    </span>
  );
}

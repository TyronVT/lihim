import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "./icons";

export type StatusRowState = "running" | "done" | "failed";

export interface StatusRowProps {
  state: StatusRowState;
  /** "Opening…" / "Adding 3 new members…" / "Didn't open" — words always, never a bare line. */
  title: ReactNode;
  /** The words of the failure are in `body`, with an icon of their own (StatusPill). */
  statusInBody?: boolean;
  /** Second line: "Usually under a minute." / "They can't answer new polls yet." */
  body?: ReactNode;
  /** Failed: the recovery action, e.g. `<Button variant="secondary" block={false} icon="retry">Try again</Button>`. */
  action?: ReactNode;
  /** Right slot, e.g. an OverflowMenu with "Discard" (P6). */
  trailing?: ReactNode;
  className?: string;
}

/**
 * Status of a background job (lihim-UIUX-SPEC.md §6): L4 "Adding members" (R6) and L3
 * "Opening…" rows (P6).
 * - running → --text-1 title, indeterminate silver line along the bottom (it pulses under
 *   reduced motion), announced politely.
 * - done    → --success check + words.
 * - failed  → --danger icon before the words that say so, title, body, and the action button; announced as an alert.
 */
export function StatusRow({ state, title, statusInBody, body, action, trailing, className }: StatusRowProps) {
  return (
    <div
      role={state === "failed" ? "alert" : "status"}
      className={cn(
        "relative flex flex-col gap-3 overflow-hidden rounded-lg border border-border bg-surface p-card shadow-raised",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        {state === "done" && <Icon icon="success" className="mt-0.5 shrink-0 text-success" />}
        {state === "failed" && !statusInBody && <Icon icon="alert" className="mt-0.5 shrink-0 text-danger" />}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="text-body font-medium wrap-anywhere text-text-1">{title}</p>
          {body && <p className="text-caption text-text-2">{body}</p>}
        </div>
        {trailing && <div className="-my-2 -mr-2 shrink-0">{trailing}</div>}
      </div>
      {action && <div className="flex flex-wrap gap-3">{action}</div>}
      {state === "running" && (
        <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 overflow-hidden bg-bar-track">
          <span className="absolute inset-y-0 left-0 w-2/5 animate-progress-indeterminate bg-accent motion-reduce:w-full" />
        </span>
      )}
    </div>
  );
}

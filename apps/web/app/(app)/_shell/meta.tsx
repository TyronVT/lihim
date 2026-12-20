import { Children, type ReactNode } from "react";
import { Icon } from "@/components";
import { cn } from "@/lib/cn";
import type { Poll } from "@/lib/data";
import { formatClosing } from "@/lib/format";
import { pollDisplayStatus } from "@/lib/poll";

/**
 * Facts in one line with a dot between them. The dot belongs to the fact after it and stands in a
 * margin that is cut off, so a line never starts or ends with a loose dot when the facts wrap.
 */
export function Meta({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("block overflow-hidden", className)}>
      <span className="-ml-4 flex flex-wrap">
        {Children.toArray(children).map((fact, i) => (
          <span key={i} className="relative pl-4 before:absolute before:left-1.5 before:text-text-3 before:content-['·'] tabular">
            {fact}
          </span>
        ))}
      </span>
    </span>
  );
}

/** "Closes Tue, 11:00 PM" / "Closed Dec 11". Less than 6 hours left: the clock and the warning tone. */
export function ClosingTime({ poll, now }: { poll: Pick<Poll, "status" | "closesAt">; now?: number }) {
  const soon = pollDisplayStatus(poll, now) === "closing-soon";
  return (
    <span className={cn(soon && "inline-flex items-center gap-1 font-medium text-warning")}>
      {soon && <Icon icon="closing" size={16} className="shrink-0" />}
      {formatClosing(poll.closesAt, now)}
    </span>
  );
}

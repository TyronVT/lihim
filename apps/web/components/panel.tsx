import { useId, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface PanelProps {
  title: ReactNode;
  /** Right side of the bar: a count, a small button. */
  action?: ReactNode;
  children: ReactNode;
  /** No padding, for lists and tables that go to the edges. */
  flush?: boolean;
  className?: string;
}

/** A section that stands apart: a card with its title in a tinted bar. For light grouping, use Section. */
export function Panel({ title, action, children, flush, className }: PanelProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn("overflow-clip rounded-lg border border-border bg-surface shadow-raised", className)}>
      <div className="flex min-h-12 items-center justify-between gap-3 border-b border-border bg-surface-tint px-card py-1">
        <h2 id={id} className="min-w-0 text-body font-semibold wrap-break-word text-text-1">
          {title}
        </h2>
        {action}
      </div>
      <div className={cn(!flush && "p-card")}>{children}</div>
    </section>
  );
}

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface SummaryItem {
  label: ReactNode;
  value: ReactNode;
}

/** Facts to read before a press: label left and grey, value right. Long values wrap below each other. */
export function SummaryList({ items, className }: { items: SummaryItem[]; className?: string }) {
  return (
    <dl className={cn("divide-y divide-border rounded-md border border-border", className)}>
      {items.map((item, i) => (
        <div key={i} className="flex min-h-12 flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
          <dt className="text-label text-text-2">{item.label}</dt>
          <dd className="min-w-0 text-right text-body wrap-anywhere text-text-1 tabular">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

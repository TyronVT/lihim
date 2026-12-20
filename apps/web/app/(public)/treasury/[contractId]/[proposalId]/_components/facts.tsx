import type { ReactNode } from "react";

/** Labels and values, in rows. A value that does not fit beside its label goes below it. */
export function Facts({ children }: { children: ReactNode }) {
  return <dl className="flex flex-col divide-y divide-border">{children}</dl>;
}

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 py-1.5 first:-mt-2 last:-mb-2">
      <dt className="text-label text-text-2">{label}</dt>
      <dd className="min-w-0 text-right text-body break-words text-text-1 tabular">{children}</dd>
    </div>
  );
}

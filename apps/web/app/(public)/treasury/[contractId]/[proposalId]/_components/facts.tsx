import type { ReactNode } from "react";

/** Labels and values. They stack on a phone, because an address or an amount needs the width. */
export function Facts({ children }: { children: ReactNode }) {
  return <dl className="flex flex-col gap-3">{children}</dl>;
}

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-x-4 sm:flex-row sm:items-center sm:justify-between">
      <dt className="text-label text-text-2">{label}</dt>
      <dd className="min-w-0 text-body break-words text-text-1 tabular sm:text-right">{children}</dd>
    </div>
  );
}

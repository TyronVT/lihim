"use client";

import { Icon, useBusy } from "@/components";
import { cn } from "@/lib/cn";
import { treasuryCopy } from "@/lib/treasury/copy";

/** Reads the screen again: one icon on the row of the title, for TreasuryScreen's `action`. */
export function RefreshButton({ onClick, loading }: { onClick: () => void; loading: boolean }) {
  const busy = useBusy(loading);
  const { refresh, refreshing } = treasuryCopy.proposal;
  return (
    <button
      type="button"
      aria-label={refresh}
      title={refresh}
      aria-busy={loading || undefined}
      onClick={() => !loading && onClick()}
      className="inline-flex size-11 items-center justify-center rounded-md text-text-2 pressable hover:bg-surface-raised hover:text-text-1"
    >
      <Icon icon={busy ? "spinner" : "retry"} className={cn(busy && "animate-spinner")} />
      <span role="status" className="sr-only">
        {busy && refreshing}
      </span>
    </button>
  );
}

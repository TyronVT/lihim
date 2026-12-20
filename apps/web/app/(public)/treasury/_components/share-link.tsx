"use client";

import { useSyncExternalStore } from "react";
import { CopyButton } from "@/components";

const noSubscribe = () => () => {};

/** Copies the full link to a treasury page, and shows its start: with a memo it can be very long. A selection has all of it. */
export function ShareLink({ path, label }: { path: string; label: string }) {
  const link = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "") + path;
  return (
    <div className="flex flex-col gap-3">
      <p className="truncate rounded-sm bg-surface-tint px-3 py-2 font-mono text-mono text-text-2 select-all" title={link}>{link}</p>
      <CopyButton value={link}>{label}</CopyButton>
    </div>
  );
}

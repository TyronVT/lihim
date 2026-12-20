"use client";

import { useSyncExternalStore } from "react";
import { Button, notify } from "@/components";
import { copy } from "@/lib/copy";
import { treasuryCopy } from "@/lib/treasury/copy";

const noSubscribe = () => () => {};

/** Copies the full link to a treasury page, and shows it so that it can be copied by hand. */
export function ShareLink({ path, label }: { path: string; label: string }) {
  const link = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "") + path;
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link);
      notify(treasuryCopy.start.copied);
    } catch {
      notify(copy.common.copyFailed);
    }
  };
  return (
    <div className="flex flex-col gap-3">
      <p className="rounded-sm bg-surface-raised px-3 py-2 font-mono text-mono break-all text-text-1 select-all">{link}</p>
      <Button variant="secondary" icon="copy" onClick={copyLink}>
        {label}
      </Button>
    </div>
  );
}

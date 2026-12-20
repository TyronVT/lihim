"use client";

import { Button, Notice } from "@/components";
import { copy } from "@/lib/copy";
import { treasuryCopy } from "@/lib/treasury/copy";
import { useTreasury } from "@/lib/treasury/treasury-context";

/** Says that the treasury on this screen can be old, because the last read failed. */
export function StaleNotice() {
  const { stale, reading, reload } = useTreasury();
  if (!stale) return null;
  return (
    <Notice
      tone="warning"
      title={treasuryCopy.proposal.staleTitle}
      action={
        <Button variant="secondary" icon="retry" className="md:w-auto md:self-start" onClick={reload} loading={reading} loadingLabel={copy.common.loading}>
          {treasuryCopy.home.refresh}
        </Button>
      }
    >
      {treasuryCopy.proposal.stale}
    </Notice>
  );
}

"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { Button, Notice, Skeleton } from "@/components";
import { copy } from "@/lib/copy";
import { treasuryCopy } from "@/lib/treasury/copy";
import { NotTreasuryError, errorMessage } from "@/lib/treasury/errors";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { saveTreasury } from "@/lib/treasury/saved";
import { TreasuryProvider } from "@/lib/treasury/treasury-context";
import { TreasuryScreen } from "../../_components/treasury-screen";

/** Keeps a treasury that loaded in this browser's list, whichever of its pages the link opened. */
function Remember({ contractId }: { contractId: string }) {
  useEffect(() => saveTreasury(contractId), [contractId]);
  return null;
}

/** Loads the treasury in the link before any of its pages render, and explains a link that does not lead to one. */
export function TreasuryGate({ contractId, children }: { contractId: string; children: ReactNode }) {
  return (
    <TreasuryProvider
      contractId={contractId}
      loading={
        <TreasuryScreen title={treasuryCopy.area.title}>
          <p role="status" className="sr-only">
            {copy.common.loading}
          </p>
          <Skeleton className="h-36" />
          <Skeleton className="h-48" />
        </TreasuryScreen>
      }
      failed={(error, reload) => (
        <TreasuryScreen title={treasuryCopy.area.title} back={{ href: treasuryRoutes.start, label: treasuryCopy.start.savedTitle }}>
          <Notice
            tone="danger"
            title={treasuryCopy.load.failedTitle}
            action={
              // "missing" can also be a new treasury that this RPC node does not have yet.
              error instanceof NotTreasuryError && error.reason !== "missing" ? (
                <Button asChild variant="secondary">
                  <Link href={treasuryRoutes.start}>{treasuryCopy.load.backToStart}</Link>
                </Button>
              ) : (
                <Button variant="secondary" icon="retry" onClick={reload}>
                  {copy.common.retry}
                </Button>
              )
            }
          >
            {errorMessage(error)}
          </Notice>
        </TreasuryScreen>
      )}
    >
      <Remember contractId={contractId} />
      {children}
    </TreasuryProvider>
  );
}

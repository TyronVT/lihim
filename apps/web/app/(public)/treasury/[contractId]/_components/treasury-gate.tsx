"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Button, Notice, Skeleton } from "@/components";
import { copy } from "@/lib/copy";
import { treasuryCopy } from "@/lib/treasury/copy";
import { NotTreasuryError, errorMessage } from "@/lib/treasury/errors";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { TreasuryProvider } from "@/lib/treasury/treasury-context";
import { TreasuryScreen } from "../../_components/treasury-screen";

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
        <TreasuryScreen title={treasuryCopy.area.title}>
          <Notice
            tone="danger"
            title={treasuryCopy.load.failedTitle}
            action={
              error instanceof NotTreasuryError ? (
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
      {children}
    </TreasuryProvider>
  );
}

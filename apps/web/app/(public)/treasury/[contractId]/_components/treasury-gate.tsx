"use client";

import { useEffect, type ReactNode } from "react";
import { useSelectedLayoutSegment } from "next/navigation";
import { Skeleton } from "@/components";
import { copy } from "@/lib/copy";
import { truncateMiddle } from "@/lib/format";
import { treasuryCopy } from "@/lib/treasury/copy";
import { NotTreasuryError, errorMessage } from "@/lib/treasury/errors";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { saveTreasury } from "@/lib/treasury/saved";
import { TreasuryProvider } from "@/lib/treasury/treasury-context";
import { LoadFailed } from "../../_components/load-failed";
import { RefreshButton } from "../../_components/refresh-button";
import { TreasuryScreen } from "../../_components/treasury-screen";
import { useHomeTitle } from "./use-home-title";

const START = { href: treasuryRoutes.start, label: treasuryCopy.start.savedTitle };

/** Keeps a treasury that loaded in this browser's list, whichever of its pages the link opened. */
function Remember({ contractId }: { contractId: string }) {
  useEffect(() => saveTreasury(contractId), [contractId]);
  return null;
}

/** The shape of the page that comes. The home page is the only one with two columns from the start. */
function Loading({ contractId }: { contractId: string }) {
  const home = useSelectedLayoutSegment() === null;
  const title = useHomeTitle(contractId);
  return (
    <TreasuryScreen
      title={title}
      back={START}
      action={home && <RefreshButton onClick={() => {}} loading />} // so that the title keeps its width
      width={home ? "full" : "form"}
      rail={
        home && (
          <>
            <Skeleton className="h-44 rounded-lg" />
            <Skeleton className="h-48 rounded-lg" />
            <Skeleton className="h-80 rounded-lg" />
          </>
        )
      }
    >
      <p role="status" className="sr-only">
        {copy.common.loading}
      </p>
      <Skeleton className="h-44 rounded-lg" />
      <Skeleton className="h-17 rounded-lg" />
      <Skeleton className="h-48 rounded-lg" />
    </TreasuryScreen>
  );
}

function Failed({ contractId, error, reload }: { contractId: string; error: unknown; reload: () => void }) {
  const title = useHomeTitle(contractId);
  const t = treasuryCopy.load;
  const reason = error instanceof NotTreasuryError ? error.reason : null;
  if (reason === null) {
    return (
      <LoadFailed title={title} back={START} heading={t.failedTitle} retry={reload}>
        {errorMessage(error)}
      </LoadFailed>
    );
  }
  return (
    <LoadFailed
      title={reason === "otherToken" ? title : t.missingTitle}
      back={START}
      heading={reason === "missing" ? t.missingAt(truncateMiddle(contractId, 4, 4)) : t.failedTitle}
      leave={{ ...START, label: t.backToStart, icon: "treasury" }}
      // It can also be a new treasury that this RPC node does not have yet.
      retry={reason === "missing" ? reload : undefined}
    >
      {reason !== "missing" && errorMessage(error)}
    </LoadFailed>
  );
}

/** Loads the treasury in the link before any of its pages render, and explains a link that does not lead to one. */
export function TreasuryGate({ contractId, children }: { contractId: string; children: ReactNode }) {
  return (
    <TreasuryProvider
      contractId={contractId}
      loading={<Loading contractId={contractId} />}
      failed={(error, reload) => <Failed contractId={contractId} error={error} reload={reload} />}
    >
      <Remember contractId={contractId} />
      {children}
    </TreasuryProvider>
  );
}

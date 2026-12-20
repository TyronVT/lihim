"use client";

import { useEffect, type ReactNode } from "react";
import { useSelectedLayoutSegment } from "next/navigation";
import { Skeleton } from "@/components";
import { copy } from "@/lib/copy";
import { truncateMiddle } from "@/lib/format";
import { SKELETON_NOW } from "@/lib/skeleton-now";
import { treasuryCopy } from "@/lib/treasury/copy";
import { NotTreasuryError, errorMessage } from "@/lib/treasury/errors";
import { parseProposalId } from "@/lib/treasury/proposals";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { saveTreasury } from "@/lib/treasury/saved";
import { TreasuryProvider } from "@/lib/treasury/treasury-context";
import { LoadFailed } from "../../_components/load-failed";
import { RefreshButton } from "../../_components/refresh-button";
import { TreasuryScreen } from "../../_components/treasury-screen";
import { ProposalLoading } from "../[proposalId]/_components/proposal-layout";
import { useHomeTitle } from "./use-home-title";

const START = { href: treasuryRoutes.start, label: treasuryCopy.start.savedTitle };

/** Keeps a treasury that loaded in this browser's list, whichever of its pages the link opened. */
function Remember({ contractId }: { contractId: string }) {
  useEffect(() => saveTreasury(contractId), [contractId]);
  return null;
}

const FORMS: Record<string, string> = {
  deposit: treasuryCopy.deposit.title,
  propose: treasuryCopy.payment.title,
  "propose-settings": treasuryCopy.proposeSettings.title,
};

/** The shape of the page that comes: from loading.tsx, and while the treasury is read. */
export function TreasuryLoading({ contractId }: { contractId: string }) {
  const page = useSelectedLayoutSegment();
  const homeTitle = useHomeTitle(contractId);
  const { title, unknownTitle, back } = treasuryCopy.proposal;
  if (page !== null && parseProposalId(page) !== null) return <ProposalLoading contractId={contractId} title={title(page)} />;
  const home = page === null;
  return (
    <div className={SKELETON_NOW}>
      <TreasuryScreen
        title={home ? homeTitle : (FORMS[page] ?? unknownTitle)}
        back={home ? START : { href: treasuryRoutes.home(contractId), label: back }}
        action={(home || page === "deposit") && <RefreshButton onClick={() => {}} loading />} // so that the title keeps its width
        width={home || page === "propose-settings" ? "full" : "form"}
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
    </div>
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
      loading={<TreasuryLoading contractId={contractId} />}
      failed={(error, reload) => <Failed contractId={contractId} error={error} reload={reload} />}
    >
      <Remember contractId={contractId} />
      {children}
    </TreasuryProvider>
  );
}

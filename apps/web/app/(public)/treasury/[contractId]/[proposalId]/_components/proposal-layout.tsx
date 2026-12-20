import type { ReactNode } from "react";
import { Skeleton } from "@/components";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { SKELETON_NOW } from "@/lib/skeleton-now";
import { treasuryCopy } from "@/lib/treasury/copy";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { TreasuryScreen } from "../../../_components/treasury-screen";

/** A proposal while it opens: before its treasury is there, and then while the proposal is read. */
export function ProposalLoading({ contractId, title }: { contractId: string; title: string }) {
  return (
    <TreasuryScreen title={title} back={{ href: treasuryRoutes.home(contractId), label: treasuryCopy.proposal.back }} width="full">
      <p role="status" className="sr-only">
        {copy.common.loading}
      </p>
      <ProposalLayout
        className={SKELETON_NOW}
        content={<Skeleton className="h-60" />}
        action={<Skeleton className="h-56" />}
        votes={<Skeleton className="h-60" />}
        steps={<Skeleton className="h-72" />}
      />
    </TreasuryScreen>
  );
}

/**
 * On a desktop, what you can do and the votes stay in view in the right column. On a phone the
 * votes come after the steps. The DOM order is for a screen reader: content, action, votes, rest.
 */
export function ProposalLayout({
  content,
  action,
  votes,
  steps,
  rest,
  className,
}: {
  content: ReactNode;
  action: ReactNode;
  votes: ReactNode;
  steps: ReactNode;
  rest?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-section lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:max-xl:not-in-data-[sidebar=small]:grid-cols-[minmax(0,1fr)_280px] lg:grid-rows-[auto_1fr] lg:items-start", className)}>
      {content}
      <div className="flex flex-col gap-section max-lg:contents lg:sticky lg:top-(--rail-top,32px) lg:col-start-2 lg:row-span-2 lg:row-start-1">
        {action}
        <div className="max-lg:order-2">{votes}</div>
      </div>
      <div className="flex flex-col gap-section max-lg:contents">
        <div className="max-lg:order-1">{steps}</div>
        {rest && <div className="flex flex-col gap-section max-lg:order-3">{rest}</div>}
      </div>
    </div>
  );
}

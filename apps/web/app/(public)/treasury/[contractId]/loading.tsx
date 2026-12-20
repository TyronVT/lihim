"use client";

import { useParams } from "next/navigation";
import { TreasuryLoading } from "./_components/treasury-gate";

/** Also for the pages below: the router shows it in their place until they come. */
export default function Loading() {
  return <TreasuryLoading contractId={useParams<{ contractId: string }>().contractId} />;
}

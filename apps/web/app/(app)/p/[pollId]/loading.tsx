"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import { ResultsLoading, VoteLoading } from "./_components/states";

/** Also for the results: the router shows it in their place until they come. */
export default function Loading() {
  return useSelectedLayoutSegment() === "results" ? <ResultsLoading /> : <VoteLoading />;
}

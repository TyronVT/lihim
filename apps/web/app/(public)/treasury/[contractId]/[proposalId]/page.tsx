import type { Metadata } from "next";
import { treasuryCopy } from "@/lib/treasury/copy";
import { parseProposalId } from "@/lib/treasury/proposals";
import { ProposalPage } from "./_components/proposal-page";

type Props = { params: Promise<{ proposalId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { proposalId } = await params;
  const { title, unknownTitle } = treasuryCopy.proposal;
  return { title: parseProposalId(proposalId) === null ? unknownTitle : title(proposalId) };
}

export default async function TreasuryProposalPage({ params }: Props) {
  const { proposalId } = await params;
  return <ProposalPage proposalId={proposalId} />;
}

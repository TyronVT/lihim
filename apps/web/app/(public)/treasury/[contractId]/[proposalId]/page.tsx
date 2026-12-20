import { ProposalPage } from "./_components/proposal-page";

export default async function TreasuryProposalPage({ params }: { params: Promise<{ proposalId: string }> }) {
  const { proposalId } = await params;
  return <ProposalPage proposalId={proposalId} />;
}

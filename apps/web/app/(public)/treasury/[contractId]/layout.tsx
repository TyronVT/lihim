import { TreasuryGate } from "./_components/treasury-gate";

export default async function OneTreasuryLayout({
  children,
  params,
}: Readonly<{ children: React.ReactNode; params: Promise<{ contractId: string }> }>) {
  const { contractId } = await params;
  return <TreasuryGate contractId={contractId}>{children}</TreasuryGate>;
}

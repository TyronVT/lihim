import type { Metadata } from "next";
import { treasuryCopy } from "@/lib/treasury/copy";
import { OpenTreasuryForm } from "./_components/open-treasury-form";
import { SavedTreasuries } from "./_components/saved-treasuries";
import { TreasuryScreen } from "./_components/treasury-screen";

const { savedTitle, description } = treasuryCopy.start;

export const metadata: Metadata = { title: savedTitle };

export default function TreasuryStartPage() {
  return (
    <TreasuryScreen title={savedTitle} description={description} width="full" rail={<OpenTreasuryForm />}>
      <SavedTreasuries />
    </TreasuryScreen>
  );
}

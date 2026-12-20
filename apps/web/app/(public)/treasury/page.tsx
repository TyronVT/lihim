import { treasuryCopy } from "@/lib/treasury/copy";
import { OpenTreasuryForm } from "./_components/open-treasury-form";
import { SavedTreasuries } from "./_components/saved-treasuries";
import { TreasuryScreen } from "./_components/treasury-screen";

export default function TreasuryStartPage() {
  return (
    <TreasuryScreen title={treasuryCopy.area.title} description={treasuryCopy.area.description}>
      <SavedTreasuries />
      <OpenTreasuryForm />
    </TreasuryScreen>
  );
}

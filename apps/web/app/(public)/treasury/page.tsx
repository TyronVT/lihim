import { treasuryCopy } from "@/lib/treasury/copy";
import { TreasuryScreen } from "./_components/treasury-screen";

export default function TreasuryStartPage() {
  return (
    <TreasuryScreen title={treasuryCopy.area.title} description={treasuryCopy.area.description}>
      {null}
    </TreasuryScreen>
  );
}

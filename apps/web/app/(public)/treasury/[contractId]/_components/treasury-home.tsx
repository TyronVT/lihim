"use client";

import { formatAmount } from "@lihim/treasury";
import { treasuryCopy } from "@/lib/treasury/copy";
import { useTreasury } from "@/lib/treasury/treasury-context";
import { TreasuryScreen } from "../../_components/treasury-screen";

export function TreasuryHome() {
  const { status, token } = useTreasury();
  return (
    <TreasuryScreen title={treasuryCopy.area.title}>
      <p className="text-display text-text-1 tabular">
        {formatAmount(status.balance)} {token.code}
      </p>
    </TreasuryScreen>
  );
}

import type { Metadata } from "next";
import { AppShell } from "@/components";
import { copy } from "@/lib/copy";
import { treasuryCopy } from "@/lib/treasury/copy";
import { WalletProvider } from "@/lib/treasury/wallet";
import { TreasuryBar } from "./_components/treasury-bar";
import { WalletButton } from "./_components/wallet-button";

export const metadata: Metadata = {
  title: { default: treasuryCopy.area.title, template: `%s · ${copy.brand.name}` },
  description: treasuryCopy.area.description,
};

/** The treasury area: no passkey sign-in, no Lihim server. Only the Stellar RPC and the user's wallet. */
export default function TreasuryLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <WalletProvider>
      <AppShell wallet={<WalletButton place="sidebar" />}>
        <TreasuryBar />
        {children}
      </AppShell>
    </WalletProvider>
  );
}

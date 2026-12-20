import type { Metadata } from "next";
import { FocusedTopBar } from "@/components";
import { treasuryCopy } from "@/lib/treasury/copy";
import { WalletProvider } from "@/lib/treasury/wallet";
import { TreasuryBar } from "./_components/treasury-bar";

export const metadata: Metadata = {
  title: treasuryCopy.area.title,
  description: treasuryCopy.area.description,
};

/** The treasury area: no passkey sign-in, no Lihim server. Only the Stellar RPC and the user's wallet. */
export default function TreasuryLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <WalletProvider>
      <FocusedTopBar className="lg:hidden" />
      <TreasuryBar />
      {children}
    </WalletProvider>
  );
}

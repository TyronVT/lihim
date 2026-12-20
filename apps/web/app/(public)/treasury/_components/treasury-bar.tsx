import Link from "next/link";
import { Icon } from "@/components";
import { treasuryCopy } from "@/lib/treasury/copy";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { WalletButton } from "./wallet-button";

/** On every treasury screen: "Testnet", the link to the limits, and the wallet. */
export function TreasuryBar() {
  return (
    <div role="region" aria-label={treasuryCopy.area.barLabel} className="border-b border-border bg-bg">
      <div className="mx-auto flex min-h-14 w-full flex-wrap items-center gap-x-4 gap-y-1 px-gutter py-1 lg:px-8">
        <span className="inline-flex h-6 items-center gap-1.5 rounded-full border border-border px-2.5 text-caption font-medium text-warning">
          <Icon icon="warning" size={14} />
          {treasuryCopy.area.testnet}
        </span>
        <Link
          href={treasuryRoutes.limits}
          className="inline-flex min-h-12 min-w-12 items-center justify-center text-label text-text-2 underline underline-offset-4 hover:text-text-1"
        >
          {treasuryCopy.area.limitsLink}
        </Link>
        <div tabIndex={-1} className="ml-auto outline-none">
          <WalletButton />
        </div>
      </div>
    </div>
  );
}

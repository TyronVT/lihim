"use client";

import { usePathname } from "next/navigation";
import { useCallback } from "react";
import { Icon, Mark, OverflowMenu } from "@/components";
import { Link } from "@/components/link";
import { copy } from "@/lib/copy";
import { APP_HOME, LANDING } from "@/lib/routes";
import { useSession } from "@/lib/session";
import { treasuryCopy } from "@/lib/treasury/copy";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { WalletButton } from "./wallet-button";

/**
 * The one bar of the treasury: the list, "Test network", the pages around it, and the wallet.
 * There is no "Sign in": the treasury needs no account, and a sign-in that returns to a treasury
 * would show the server both at the same time.
 */
export function TreasuryBar() {
  const pathname = usePathname();
  const signedIn = useSession().status === "signed-in";
  const links = [
    { label: treasuryCopy.area.limitsLink, icon: "info" as const, href: treasuryRoutes.limits },
    { label: copy.shell.privacy, icon: "anonymous" as const, href: "/privacy" },
    signedIn
      ? { label: copy.shell.groupsHome, icon: "groups" as const, href: APP_HOME }
      : { label: treasuryCopy.area.lihimHome, icon: "arrowRight" as const, href: LANDING },
  ];
  // With large text the bar has two rows. What gets the focus must not stop behind it.
  const measure = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const { style } = document.documentElement;
    const observer = new ResizeObserver(() => (style.scrollPaddingTop = `${el.offsetHeight + 24}px`));
    observer.observe(el);
    return () => {
      observer.disconnect();
      style.scrollPaddingTop = "";
    };
  }, []);
  return (
    <header ref={measure} className="sticky top-0 z-30 border-b border-border bg-bg pt-[env(safe-area-inset-top)]">
      <div
        role="region"
        aria-label={treasuryCopy.area.barLabel}
        className="mx-auto flex min-h-14 w-full flex-wrap items-center gap-x-2 px-gutter-safe lg:gap-x-3 lg:px-8"
      >
        <Link
          href={treasuryRoutes.start}
          aria-current={pathname === treasuryRoutes.start ? "page" : undefined}
          className="flex min-h-11 items-center gap-2.5 rounded-md pressable-row"
        >
          {/* "Connect wallet" needs its place on a narrow phone. */}
          <span className="contents max-[389px]:hidden">
            <Mark size={28} />
          </span>
          <span className="flex flex-col lg:flex-row lg:items-center lg:gap-4">
            <span className="text-body leading-tight font-semibold text-text-1">{treasuryCopy.area.title}</span>{" "}
            <span className="flex items-center gap-1 text-caption whitespace-nowrap text-text-2">
              <Icon icon="warning" size={16} className="shrink-0 text-warning max-lg:size-3.5" />
              {treasuryCopy.area.testnet}
              <span className="max-lg:hidden">· {copy.shell.treasuryNote}</span>
            </span>
          </span>
        </Link>
        <nav aria-label={copy.shell.sidebarLabel} className="ml-auto flex items-center max-lg:hidden">
          {links.map(({ label, icon, href }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              className="inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-label text-text-2 pressable-row hover:text-text-1 [&[aria-current]]:text-text-1"
            >
              <Icon icon={icon} size={16} />
              {label}
            </Link>
          ))}
        </nav>
        {/* Not two times "Get a wallet" on a screen. It keeps its place, so that nothing beside it moves. */}
        <div tabIndex={-1} className="min-w-0 outline-none max-lg:ml-auto [body:has([data-get-wallet])_&]:invisible">
          <WalletButton bar />
        </div>
        <OverflowMenu icon="menu" label={copy.shell.menu} items={links} className="-mr-3 size-11 lg:hidden" />
      </div>
    </header>
  );
}

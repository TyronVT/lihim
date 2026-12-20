"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/cn";
import { rememberLastGroup } from "@/lib/last-group";
import { signInHref, useSession } from "@/lib/session";
import { Button } from "./button";
import { Icon } from "./icons";
import { InfoLink } from "./info-link";
import { Link } from "./link";
import { OverflowMenu, type OverflowMenuItem } from "./overflow-menu";
import { Sidebar } from "./sidebar";
import { Lockup } from "./wordmark";
import { APP_HOME, INFO, LANDING } from "@/lib/routes";
import { treasuryRoutes } from "@/lib/treasury/routes";

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

interface ShellContextValue {
  /** Group the sidebar marks as current: set by useCurrentGroup, else read from /g/[groupId]. */
  currentGroupId: string | null;
  setExplicitGroupId: (id: string | null) => void;
  /** Re-read the sidebar's group list (after create, join, leave). */
  refreshGroups: () => void;
  groupsVersion: number;
}

const ShellContext = createContext<ShellContextValue | null>(null);

/** Shell helpers for screens. Safe outside a shell (no-ops). */
export function useShell() {
  const ctx = useContext(ShellContext);
  return {
    inAppShell: ctx !== null,
    currentGroupId: ctx?.currentGroupId ?? null,
    /** Call after createGroup / redeemInvite / leaveGroup so the sidebar list updates. */
    refreshGroups: ctx?.refreshGroups ?? (() => {}),
  };
}

/**
 * Tell the sidebar which group this screen belongs to when the URL doesn't say (L6/L7 are
 * /p/[pollId]): `useCurrentGroup(poll?.groupId)`. /g/[groupId]/** is detected automatically.
 * Also remembers it as the last-visited group (desktop "/" opens it).
 */
export function useCurrentGroup(groupId: string | null | undefined) {
  const set = useContext(ShellContext)?.setExplicitGroupId;
  useEffect(() => {
    if (!set || !groupId) return;
    set(groupId);
    return () => set(null);
  }, [set, groupId]);
}

function groupIdFromPath(pathname: string): string | null {
  const m = /^\/g\/([^/]+)/.exec(pathname);
  return m ? decodeURIComponent(m[1]!) : null;
}

// ---------------------------------------------------------------------------
// AppShell (signed in: Home, L1, L3–L7, L8 signed in, L10)
// ---------------------------------------------------------------------------

/** "Skip to content" — first tab stop; jumps past the sidebar / top bar to <main id="main">. */
function SkipLink() {
  return (
    <a
      href="#main"
      className="sr-only rounded-md bg-surface-raised px-4 py-3 text-label text-text-1 shadow-raised focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50"
    >
      {copy.shell.skipToContent}
    </a>
  );
}

/**
 * Shell of the app when signed in, and of the treasury for everyone (lihim-UIUX-SPEC.md §3). Below lg
 * it adds nothing (today's mobile chrome stays). At ≥ lg: fixed sidebar, 264 px or 69 px, and the
 * page beside it; the window scrolls the page while the sidebar stays put. Mounted by
 * app/(app)/layout.tsx and app/(public)/treasury/layout.tsx.
 */
export function AppShell({ wallet, children }: { wallet?: ReactNode; children: ReactNode }) {
  const pathname = usePathname();
  const [explicitGroupId, setExplicitGroupId] = useState<string | null>(null);
  const [groupsVersion, setGroupsVersion] = useState(0);
  const refreshGroups = useCallback(() => setGroupsVersion((v) => v + 1), []);
  const currentGroupId = explicitGroupId ?? groupIdFromPath(pathname);

  useEffect(() => {
    if (currentGroupId) rememberLastGroup(currentGroupId);
  }, [currentGroupId]);

  const value = useMemo(
    () => ({ currentGroupId, setExplicitGroupId, refreshGroups, groupsVersion }),
    [currentGroupId, refreshGroups, groupsVersion],
  );

  return (
    <ShellContext.Provider value={value}>
      <div data-shell="app">
        <SkipLink />
        <div className="fixed inset-y-0 left-0 z-30 hidden w-sidebar in-data-[sidebar=small]:w-sidebar-small lg:block">
          <Sidebar currentGroupId={currentGroupId} groupsVersion={groupsVersion} wallet={wallet} />
        </div>
        <div className="lg:pl-sidebar lg:in-data-[sidebar=small]:pl-sidebar-small">{children}</div>
      </div>
    </ShellContext.Provider>
  );
}

// ---------------------------------------------------------------------------
// FocusedShell (public or pre-account: L0, L2, L8 signed out, L9)
// ---------------------------------------------------------------------------

/**
 * Top bar: Lockup, "Treasury", "Sign in" (signed out) or "Your groups" (signed in), and the "i".
 * Below md the links are in a menu. FocusedShell shows it at ≥ lg; a compact screen that wants it (L9, R8) renders
 * `<FocusedTopBar className="lg:hidden" />` itself instead of an AppBar.
 */
export function FocusedTopBar({ className }: { className?: string }) {
  const pathname = usePathname();
  const session = useSession();
  const signedIn = session.status === "signed-in";
  const signIn = !signedIn && pathname !== "/signin" && session.status !== "loading";
  const link =
    "inline-flex min-h-12 items-center gap-2 rounded-md px-3 text-label text-text-2 pressable-row hover:text-text-1";
  const menu: OverflowMenuItem[] = [
    ...(signedIn ? [{ label: copy.shell.groupsHome, icon: "groups" as const, href: APP_HOME }] : []),
    ...(signIn ? [{ label: copy.shell.signIn, icon: "passkey" as const, href: signInHref(pathname) }] : []),
    { label: copy.shell.treasury, icon: "treasury", href: treasuryRoutes.start },
    { label: copy.shell.info, icon: "info", href: INFO },
  ];
  return (
    <header className={cn("sticky top-0 z-30 border-b border-border bg-bg pt-[env(safe-area-inset-top)]", className)}>
      <div className="mx-auto flex h-14 w-full items-center gap-2 px-gutter-safe lg:h-16 lg:px-8">
        <Link
          href={signedIn ? APP_HOME : LANDING}
          aria-label={copy.shell.homeLink}
          className="inline-flex min-h-11 shrink-0 items-center rounded-md pressable-row"
        >
          <Lockup markSize={32} />
        </Link>
        <nav aria-label={copy.shell.sidebarLabel} className="ml-auto flex items-center gap-1">
          <OverflowMenu icon="menu" label={copy.shell.menu} items={menu} className="-mr-3 md:hidden" />
          <Link
            href={treasuryRoutes.start}
            className={cn(link, "max-md:hidden")}
          >
            <Icon icon="treasury" />
            {copy.shell.treasury}
            <span className="text-caption whitespace-nowrap text-text-3">{copy.shell.treasuryNote}</span>
          </Link>
          {signedIn && (
            // Not on a page that has this button itself (page not found, an old invite).
            <Button asChild variant="secondary" block={false} className="max-md:hidden in-[[data-shell]:has([data-home-action])]:hidden" icon="groups">
              <Link href={APP_HOME}>{copy.shell.groupsHome}</Link>
            </Button>
          )}
          {signIn && (
            <Button asChild variant="secondary" block={false} className="max-md:hidden" icon="passkey">
              <Link href={signInHref(pathname)}>{copy.shell.signIn}</Link>
            </Button>
          )}
          <InfoLink className="-mr-3 max-md:hidden" />
        </nav>
      </div>
    </header>
  );
}

/**
 * No sidebar, so nothing suggests the visitor is inside someone's account. Content is the
 * page's own Screen (use `width="form"` for 560; L9 `wide` for 960). Mounted by
 * app/(public)/layout.tsx, and by the auth gate for /info when signed out.
 */
export function FocusedShell({ children }: { children: ReactNode }) {
  // The treasury has the AppShell, in app/(public)/treasury/layout.tsx.
  if (usePathname().startsWith(treasuryRoutes.start)) return children;
  return (
    <div data-shell="focused" style={{ "--rail-top": "96px" } as CSSProperties}>
      <SkipLink />
      <FocusedTopBar className="hidden lg:block" />
      {children}
    </div>
  );
}

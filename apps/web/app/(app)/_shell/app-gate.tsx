"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { AppShell, FocusedShell, Icon } from "@/components";
import { copy } from "@/lib/copy";
import { INFO } from "@/lib/routes";
import { signInHref, useSession } from "@/lib/session";

/** The pages in (app) that a signed-out visitor may still see (in the FocusedShell): /info and below. */
const isInfo = (pathname: string) => pathname === INFO || pathname.startsWith(`${INFO}/`);

/**
 * Client auth gate (P1). Signed out → `router.replace("/signin?next=<path+query>")`, so push
 * links (/p/…, /g/…, D6) come back after sign-in. While the session loads, gated screens
 * show only a loader (no data the visitor can't see, no sidebar); /info renders as is.
 */
export function AppGate({ children }: { children: ReactNode }) {
  const session = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const isPublic = isInfo(pathname);
  const signedOut = session.status === "signed-out";

  useEffect(() => {
    if (signedOut && !isPublic) router.replace(signInHref(pathname + window.location.search));
  }, [signedOut, isPublic, pathname, router]);

  if (session.status === "signed-in") return <AppShell>{children}</AppShell>;
  if (isPublic) return signedOut ? <FocusedShell>{children}</FocusedShell> : <>{children}</>;
  return (
    <p role="status" className="flex min-h-dvh items-center justify-center gap-2 text-label text-text-2">
      <Icon icon="spinner" className="animate-spinner" />
      {copy.common.loading}
    </p>
  );
}

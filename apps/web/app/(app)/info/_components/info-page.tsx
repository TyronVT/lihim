"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { AppBar, HIDE_IN_SHELL_LG, Screen, ShellHeader } from "@/components";
import { cn } from "@/lib/cn";
import { APP_HOME, INFO, LANDING } from "@/lib/routes";
import { useSession } from "@/lib/session";

/** Not in the TypeScript DOM types of every version we build with. */
const canGoBack = () => (window as { navigation?: { canGoBack: boolean } }).navigation?.canGoBack ?? false;

/**
 * The frame of the information pages: Back and the title on one row, then the intro, in the 640
 * reading column. Many screens link here, so Back goes to the page before. Without one, it goes to
 * the list, and from the list (`top`) home.
 */
export function InfoPage({ title, intro, top, children }: { title: string; intro?: string; top?: boolean; children: ReactNode }) {
  const router = useRouter();
  const home = useSession().status === "signed-in" ? APP_HOME : LANDING;
  const href = top ? home : INFO;
  const onBack = () => (canGoBack() ? router.back() : router.push(href));
  return (
    <>
      <AppBar title={title} backHref={href} onBack={onBack} />
      <Screen width="reading" header={<ShellHeader back={{ href, onBack }} title={title} context={intro} />}>
        {intro && <p className={cn("text-body text-text-2", HIDE_IN_SHELL_LG)}>{intro}</p>}
        {children}
      </Screen>
    </>
  );
}

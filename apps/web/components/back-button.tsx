"use client";

import type { MouseEvent } from "react";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/cn";
import { APP_BAR_ICON_SIZE, Icon } from "./icons";
import { Link } from "./link";

export interface BackButtonProps {
  href: string;
  /** Name of the place it goes to ("Art Guild"), or the whole name when it starts with "Back". */
  label?: string;
  /** Goes back in another way than the link: to the page before, or to the step before. */
  onBack?: () => void;
  className?: string;
}

/** The Navigation API. Without it, the link opens the page at its top. */
interface NavigationLike {
  currentEntry: { index: number } | null;
  entries(): { url: string | null }[];
}

/** If the user came from the page that the link goes to, go back in the history: that keeps the place on it. */
function goBack(e: MouseEvent<HTMLAnchorElement>) {
  if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const { navigation } = window as { navigation?: NavigationLike };
  const before = navigation?.entries()[(navigation.currentEntry?.index ?? 0) - 1]?.url;
  if (!before || new URL(before).pathname !== e.currentTarget.pathname) return;
  e.preventDefault();
  window.history.back();
}

/**
 * Back, on the row of the title: 44 px, icon only. The arrow itself stands on the margin, so it
 * lines up with the text below. The place it goes to is its accessible name and its tooltip.
 */
export function BackButton({ href, label = copy.common.back, onBack, className }: BackButtonProps) {
  const name = label.startsWith(copy.common.back) ? label : copy.common.backTo(label);
  return (
    <Link
      href={href}
      aria-label={name}
      title={name}
      onClick={(e) => {
        if (!onBack) return goBack(e);
        e.preventDefault();
        onBack();
      }}
      className={cn(
        "-ml-2.5 inline-flex size-11 shrink-0 items-center justify-center rounded-md text-text-1 pressable hover:bg-surface-raised",
        className,
      )}
    >
      <Icon icon="arrowLeft" size={APP_BAR_ICON_SIZE} />
    </Link>
  );
}

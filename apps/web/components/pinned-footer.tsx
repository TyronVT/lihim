"use client";

import { useCallback, type ReactNode } from "react";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/cn";
import { HIDE_IN_SHELL_LG } from "./shell-classes";

export interface PinnedFooterProps {
  /** Usually one primary <Button>; a caption/secondary line above it is fine. */
  children: ReactNode;
  /** Match `<Screen wide>`. */
  wide?: boolean;
  className?: string;
}

/**
 * Bottom-pinned action area: 16 px padding + safe-area inset, --bg behind it so
 * scrolled content doesn't show through. Pair with `<Screen withFooter>`.
 * Inside a shell it is removed at ≥ lg: put the same primary in the ShellHeader `actions`
 * (lihim-UIUX-SPEC.md §3 "Pinned footer → Removed; action moves to page header").
 */
export function PinnedFooter({ children, wide, className }: PinnedFooterProps) {
  // The real height, for the padding of the page, the focus scroll and the toasts. 0 when hidden (lg).
  const measure = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => root.style.setProperty("--footer-height", `${el.offsetHeight}px`));
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--footer-height");
    };
  }, []);
  return (
    <div
      ref={measure}
      role="region"
      aria-label={copy.shell.actions}
      className={cn("fixed inset-x-0 bottom-0 z-20 border-t border-border bg-bg", HIDE_IN_SHELL_LG)}
    >
      <div
        className={cn(
          "mx-auto flex w-full flex-col gap-3 px-gutter-safe pt-4 pb-[calc(16px+env(safe-area-inset-bottom))]",
          wide ? "max-w-wide" : "max-w-app md:max-w-form",
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}

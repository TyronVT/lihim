"use client";

import { useEffect, useState } from "react";

/**
 * Keeps a panel in the page until its closing transition ends. Radix waits for keyframes before it
 * unmounts, but not for transitions, and only a transition can turn around in the middle.
 */
export function useMounted(open: boolean, panel: HTMLElement | null): boolean {
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  useEffect(() => {
    if (open || !mounted) return;
    let live = true;
    const frame = requestAnimationFrame(async () => {
      await Promise.allSettled((panel?.getAnimations() ?? []).map((a) => a.finished));
      if (live) setMounted(false);
    });
    return () => {
      live = false;
      cancelAnimationFrame(frame);
    };
  }, [open, mounted, panel]);
  return mounted;
}

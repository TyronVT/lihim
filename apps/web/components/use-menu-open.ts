"use client";

import { useEffect, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useMounted } from "./use-mounted";

/**
 * How our menus open. Radix opens on touch *down*, so a scroll that starts on the button would open
 * it: here a finger opens on the tap. `instant` is true after a key: a key press gets no motion.
 * Render the portal only while `mounted`. A press on the button while the menu leaves opens it again.
 */
export function useMenuOpen() {
  const [open, setOpen] = useState(false);
  const [instant, setInstant] = useState(false);
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const [panel, setPanel] = useState<HTMLDivElement | null>(null);
  const mounted = useMounted(open, panel);
  useEffect(() => {
    if (!panel || open) return;
    return () => {
      if (panel.isConnected && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
    };
  }, [open, panel]);
  return {
    mounted,
    button,
    root: { open, onOpenChange: setOpen, modal: false },
    trigger: {
      ref: setButton,
      onPointerDown: (e: PointerEvent) => {
        setInstant(false);
        if (e.pointerType !== "mouse") e.preventDefault();
      },
      onClick: (e: { nativeEvent: Event }) => {
        if ((e.nativeEvent as globalThis.PointerEvent).pointerType !== "mouse") setOpen(!open);
      },
      onKeyDown: (e: KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") setInstant(true);
      },
    },
    portal: { forceMount: true as const },
    content: {
      ref: setPanel,
      forceMount: true as const,
      "data-instant": instant ? "" : undefined,
      // The button itself says open or closed. Without this the menu closes after it.
      onInteractOutside: (e: { target: EventTarget | null; preventDefault: () => void }) => {
        if (e.target instanceof Node && button?.contains(e.target)) e.preventDefault();
      },
    },
  };
}

export const MENU_PANEL =
  "menu-panel z-60 max-h-(--radix-dropdown-menu-content-available-height) max-w-[calc(100vw-24px)] overflow-y-auto overscroll-contain rounded-md border border-border bg-surface-raised p-1 shadow-raised";
export const MENU_ITEM =
  "flex min-h-12 cursor-pointer items-center gap-3 rounded-sm px-3 py-2 text-label outline-none data-[disabled]:cursor-not-allowed data-[disabled]:text-text-3 data-[highlighted]:bg-surface-tint active:bg-surface-tint active:opacity-75";

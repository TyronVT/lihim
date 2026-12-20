"use client";

import { useSyncExternalStore } from "react";

export const SIDEBAR_STORAGE_KEY = "lihim:sidebar";
const SMALL = "small";

/**
 * Runs in <head> before first paint (see app/layout.tsx), so a small sidebar is small at once.
 * The look follows the attribute in CSS (`in-data-[sidebar=small]:`), and not React.
 */
export const sidebarInitScript = `(function(){try{if(localStorage.getItem("${SIDEBAR_STORAGE_KEY}")==="${SMALL}")document.documentElement.setAttribute("data-sidebar","${SMALL}")}catch(e){}})();`;

export type SidebarArea = "polls" | "treasury";

/** The sections that the user opened and closed. null: no choice yet, so the area of the page is the open one. */
type Sections = Record<SidebarArea, boolean> | null;

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function setSidebarSmall(small: boolean): void {
  if (small) document.documentElement.setAttribute("data-sidebar", SMALL);
  else document.documentElement.removeAttribute("data-sidebar");
  try {
    if (small) localStorage.setItem(SIDEBAR_STORAGE_KEY, SMALL);
    else localStorage.removeItem(SIDEBAR_STORAGE_KEY);
  } catch {
    // Storage blocked: the attribute still applies for this page view.
  }
  changed();
}

/** Only for names, tooltips and what a press does. */
export const useSidebarSmall = () =>
  useSyncExternalStore(subscribe, () => document.documentElement.getAttribute("data-sidebar") === SMALL, () => false);

// Not stored on purpose: with "Polls" open again after a reload, each treasury page would ask for the groups of the user.
let sections: Sections = null;

export function setSidebarSections(next: Sections): void {
  sections = next;
  changed();
}

export const useSidebarSections = () => useSyncExternalStore(subscribe, () => sections, () => null);

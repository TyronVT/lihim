"use client";

import { useCallback, useSyncExternalStore } from "react";

/** "system" = follow prefers-color-scheme (no data-theme attribute). */
export type ThemePreference = "system" | "dark" | "light";

export const THEME_STORAGE_KEY = "lihim:theme";

/**
 * The --bg of each theme, for the browser's own bars. Lower case on purpose: React takes a <meta>
 * with the same name and content as one of app/layout.tsx for its own, and moves it.
 */
const THEME_COLOR = { dark: "#0a0b0d", light: "#f6f6f7" } as const;

/**
 * Runs in <head> before first paint (see app/layout.tsx) so a stored override never
 * flashes the wrong theme. Kept tiny and dependency-free; mirrors applyTheme().
 */
export const themeInitScript = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}"),c=${JSON.stringify(THEME_COLOR)}[t];if(!c)return;document.documentElement.setAttribute("data-theme",t);var m=document.createElement("meta");m.name="theme-color";m.content=c;m.setAttribute("data-forced-theme","");document.head.prepend(m);}catch(e){}})();`;

const listeners = new Set<() => void>();

function readPreference(): ThemePreference {
  try {
    const t = localStorage.getItem(THEME_STORAGE_KEY);
    return t === "light" || t === "dark" ? t : "system";
  } catch {
    return "system";
  }
}

export function applyTheme(pref: ThemePreference): void {
  const root = document.documentElement;
  // Without this, controls fade for 120 ms on a page that already has the new colour.
  root.setAttribute("data-theme-switching", "");
  document.querySelector("meta[data-forced-theme]")?.remove();
  if (pref === "system") root.removeAttribute("data-theme");
  else {
    root.setAttribute("data-theme", pref);
    // The browser takes the first theme-color that matches, so this one goes before the two of the layout.
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.content = THEME_COLOR[pref];
    meta.setAttribute("data-forced-theme", "");
    document.head.prepend(meta);
  }
  void root.offsetHeight;
  requestAnimationFrame(() => root.removeAttribute("data-theme-switching"));
  try {
    if (pref === "system") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    // Storage blocked: the attribute still applies for this page view.
  }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Current preference + setter, for a settings control (see components/theme-select.tsx). */
export function useThemePreference(): [ThemePreference, (p: ThemePreference) => void] {
  const pref = useSyncExternalStore(subscribe, readPreference, () => "system" as const);
  const set = useCallback((p: ThemePreference) => applyTheme(p), []);
  return [pref, set];
}

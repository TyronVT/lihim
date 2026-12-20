"use client";

import { useSyncExternalStore } from "react";

/**
 * The treasuries opened in this browser, newest first. The contract cannot list the treasuries
 * of a member, so the app remembers them here. The list is never sent to a server.
 */
export interface SavedTreasury {
  id: string;
  /** A name that the user gave it, or "". */
  name: string;
}

const KEY = "lihim:treasuries:v1";
const NONE: SavedTreasury[] = [];

const listeners = new Set<() => void>();
/** Holds the list for this page view if storage is blocked. */
let memory: string | null = null;
let parsed: { raw: string | null; list: SavedTreasury[] } = { raw: null, list: NONE };

function parse(raw: string | null): SavedTreasury[] {
  try {
    const list: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(list)) return NONE;
    return list
      .filter((item) => /^C[A-Z2-7]{55}$/.test(item?.id))
      .map(({ id, name }) => ({ id, name: typeof name === "string" ? name : "" }));
  } catch {
    return NONE;
  }
}

export function savedTreasuries(): SavedTreasury[] {
  let raw = memory;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    // Storage blocked: use this page view's list.
  }
  if (raw !== parsed.raw) parsed = { raw, list: parse(raw) };
  return parsed.list;
}

function write(list: SavedTreasury[]) {
  memory = JSON.stringify(list);
  try {
    localStorage.setItem(KEY, memory);
  } catch {
    // Storage blocked: the list lasts for this page view only.
  }
  listeners.forEach((listener) => listener());
}

/** Adds a treasury, or moves it to the top with the name it has. */
export function saveTreasury(contractId: string): void {
  const list = savedTreasuries();
  if (list[0]?.id === contractId) return;
  const saved = list.find(({ id }) => id === contractId) ?? { id: contractId, name: "" };
  write([saved, ...list.filter((item) => item !== saved)]);
}

export function renameTreasury(id: string, name: string): void {
  write(savedTreasuries().map((item) => (item.id === id ? { id, name: name.trim() } : item)));
}

export function removeTreasury(id: string): void {
  write(savedTreasuries().filter((item) => item.id !== id));
}

/** Takes a removal back: the same treasury, at the place in the list that it had. */
export function restoreTreasury(saved: SavedTreasury, index: number): void {
  const list = savedTreasuries().filter(({ id }) => id !== saved.id);
  list.splice(index, 0, saved);
  write(list);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener); // changes from other tabs
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** Empty on the server and during hydration. */
export function useSavedTreasuries(): SavedTreasury[] {
  return useSyncExternalStore(subscribe, savedTreasuries, () => NONE);
}

/** The contract ID in a pasted ID or treasury link. It is not checked here: `loadTreasury` does that. */
export function contractIdFrom(text: string): string {
  return /\/treasury\/([^/?#\s]+)/.exec(text)?.[1] ?? text.trim();
}

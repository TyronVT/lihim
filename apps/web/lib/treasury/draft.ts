"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

/** What a person typed in a form, kept in this tab until it is sent, so that Back or a reload does not lose it. */
const keyOf = (name: string) => `lihim:draft:v1:${name}`;

const listeners = new Set<() => void>();
/** Holds the drafts for this page view if storage is blocked. */
const memory = new Map<string, string>();

function read(name: string): string | null {
  try {
    return sessionStorage.getItem(keyOf(name));
  } catch {
    return memory.get(name) ?? null;
  }
}

function write(name: string, raw: string | null): void {
  if (raw === null) memory.delete(name);
  else memory.set(name, raw);
  try {
    if (raw === null) sessionStorage.removeItem(keyOf(name));
    else sessionStorage.setItem(keyOf(name), raw);
  } catch {
    // Storage blocked: the draft lasts for this page view only.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Like useState. `initial` must not change between renders. `clear` goes back to it, after the form is sent. */
export function useDraft<T>(name: string, initial: T): [T, (value: T) => void, () => void] {
  const raw = useSyncExternalStore(subscribe, () => read(name), () => null);
  const value = useMemo((): T => {
    try {
      return raw === null ? initial : (JSON.parse(raw) as T);
    } catch {
      return initial;
    }
  }, [raw, initial]);
  const set = useCallback((next: T) => write(name, JSON.stringify(next)), [name]);
  const clear = useCallback(() => write(name, null), [name]);
  return [value, set, clear];
}

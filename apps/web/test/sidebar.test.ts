import { afterEach, expect, it, vi } from "vitest";
import { SIDEBAR_STORAGE_KEY, setSidebarSmall, sidebarInitScript } from "@/lib/sidebar";

afterEach(() => vi.unstubAllGlobals());

function page(storage: Partial<Storage>) {
  const attributes = new Map<string, string>();
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("document", {
    documentElement: { setAttribute: (k: string, v: string) => attributes.set(k, v), removeAttribute: (k: string) => attributes.delete(k) },
  });
  return attributes;
}
const load = () => new Function(sidebarInitScript)();

it("the next page load has the width that the user chose, before React", () => {
  const stored = new Map<string, string>();
  const storage = {
    getItem: (k: string) => stored.get(k) ?? null,
    setItem: (k: string, v: string) => void stored.set(k, v),
    removeItem: (k: string) => void stored.delete(k),
  };
  page(storage);
  setSidebarSmall(true);
  expect(stored.get(SIDEBAR_STORAGE_KEY)).toBe("small");

  let html = page(storage);
  load();
  expect(html.get("data-sidebar")).toBe("small");

  setSidebarSmall(false);
  html = page(storage);
  load();
  expect(html.has("data-sidebar")).toBe(false);
});

it("works for this page view when storage is blocked", () => {
  const blocked = () => {
    throw new Error("blocked");
  };
  const html = page({ getItem: blocked, setItem: blocked, removeItem: blocked });
  expect(load).not.toThrow();
  setSidebarSmall(true);
  expect(html.get("data-sidebar")).toBe("small");
});

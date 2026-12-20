import { beforeEach, expect, test, vi } from "vitest";

const A = `C${"A".repeat(55)}`;
const B = `C${"B".repeat(55)}`;
const KEY = "lihim:treasuries:v1";
let store: Map<string, string>;
let saved: typeof import("@/lib/treasury/saved");

beforeEach(async () => {
  store = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  });
  vi.resetModules();
  saved = await import("@/lib/treasury/saved");
});

test("opening a treasury again moves it to the top and keeps its name", () => {
  saved.saveTreasury(A);
  saved.renameTreasury(A, " Trip ");
  saved.saveTreasury(B);
  saved.saveTreasury(A);
  expect(saved.savedTreasuries()).toEqual([{ id: A, name: "Trip" }, { id: B, name: "" }]);
  saved.removeTreasury(A);
  expect(saved.savedTreasuries()).toEqual([{ id: B, name: "" }]);
});

test("a removal can be taken back, with the name and the place in the list", () => {
  saved.saveTreasury(A);
  saved.renameTreasury(A, "Trip");
  saved.saveTreasury(B);
  saved.removeTreasury(A);
  saved.restoreTreasury({ id: A, name: "Trip" }, 1);
  saved.restoreTreasury({ id: A, name: "Trip" }, 1);
  expect(saved.savedTreasuries()).toEqual([{ id: B, name: "" }, { id: A, name: "Trip" }]);
});

test("damaged content gives the entries that are still good", () => {
  for (const raw of ["{", "null", "{}", "7"]) {
    store.set(KEY, raw);
    expect(saved.savedTreasuries()).toEqual([]);
  }
  store.set(KEY, JSON.stringify([null, 3, { id: "javascript:x" }, { id: A, name: 5 }]));
  expect(saved.savedTreasuries()).toEqual([{ id: A, name: "" }]);
});

test("blocked storage keeps the list for the page view", () => {
  const blocked = () => {
    throw new Error("blocked");
  };
  vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });
  saved.saveTreasury(A);
  expect(saved.savedTreasuries()).toEqual([{ id: A, name: "" }]);
});

test("the contract ID comes from a pasted ID or link", () => {
  expect(saved.contractIdFrom(` ${A}\n`)).toBe(A);
  expect(saved.contractIdFrom(`https://lihim.example/treasury/${A}`)).toBe(A);
  expect(saved.contractIdFrom(`http://localhost:3000/treasury/${A}/2?x=1#memo=a`)).toBe(A);
});

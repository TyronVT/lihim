import { describe, expect, it } from "vitest";
import { memoFragment, memoFromFragment, memoHash } from "@/lib/treasury/memo";

describe("memo", () => {
  it("hashes the exact UTF-8 text with SHA-256", () => {
    // printf 'Bayad sa venue – ₱500' | shasum -a 256
    expect(Buffer.from(memoHash("Bayad sa venue – ₱500")).toString("hex")).toBe("63caaef24d8705872d40cfd6a6e36c7e13001e191c79cfcbbc07035fc56868fb");
    expect(memoHash("a ")).not.toEqual(memoHash("a"));
  });

  it.each(["Venue deposit, invoice 42", "50% #memo=x & ₱500\nline 2 👩‍👩‍👧", " a+b ", ""])("survives a link: %j", (text) => {
    expect(memoFromFragment(memoFragment(text))).toBe(text);
  });

  it("keeps the hash of text with half a surrogate pair", () => {
    const text = "x\ud83d";
    expect(memoHash(memoFromFragment(memoFragment(text))!)).toEqual(memoHash(text));
  });

  it.each(["", "#", "#main", "#memo", "memo=x", "#memo=%E0%A4%A", "#memo=%"])("refuses %j", (fragment) => {
    expect(memoFromFragment(fragment)).toBeNull();
  });
});

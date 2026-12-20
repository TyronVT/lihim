import { describe, expect, it } from "vitest";
import type { TreasuryStatus } from "@lihim/treasury";
import { Keypair, StrKey } from "@stellar/stellar-sdk";
import { treasuryCopy } from "@/lib/treasury/copy";
import { amountError, amountWarnings, parsePayment, readAmount } from "@/lib/treasury/payment";

const contract = () => StrKey.encodeContract(Keypair.random().rawPublicKey());
const treasury = contract();
const account = Keypair.random().publicKey();
const good = { recipient: account, amount: "12.5", memo: "Venue deposit" };

describe("readAmount", () => {
  it.each([
    ["1", 1_0000000n],
    [" 12.5 ", 12_5000000n],
    ["0.0000001", 1n],
    ["922337203685.4775807", 9223372036854775807n],
    ["1,000", 1000_0000000n],
    [" 1,234,567.5 ", 1234567_5000000n],
  ])("reads %j", (text, amount) => expect(readAmount(text)).toBe(amount));

  it.each(["", "0", "0.0", "-1", "+1", "abc", "1e3", "1,5", "0,500", "0,050", "00,100", "1,00", "1000,000", "1,000,", ",100", "1.", ".5", "0.12345678", "9".repeat(40)])("refuses %j", (text) =>
    expect(readAmount(text)).toBeNull(),
  );

  it("says what is wrong", () => {
    const t = treasuryCopy.payment;
    expect(["", " ", "x", "-1", "1,5", "0", "0.00", "0.12345678", "9".repeat(40)].map(amountError)).toEqual([
      t.amountMissing,
      t.amountMissing,
      t.invalidAmount,
      t.invalidAmount,
      t.invalidAmount,
      t.amountZero,
      t.amountZero,
      t.amountDecimals,
      t.amountTooLarge,
    ]);
  });
});

describe("parsePayment", () => {
  it("accepts an account and a contract, and keeps the memo exactly as typed", () => {
    const memo = " Bayad – ₱500\n";
    expect(parsePayment({ recipient: ` ${account} `, amount: "12.5", memo }, treasury).payment).toEqual({ recipient: account, amount: 12_5000000n, memo });
    expect(parsePayment({ ...good, recipient: contract() }, treasury).errors).toBeNull();
  });

  it("names each wrong field, in the order of the form", () => {
    expect(Object.keys(parsePayment({ recipient: "GABC", amount: "0", memo: " \n" }, treasury).errors!)).toEqual(["recipient", "amount", "memo"]);
  });

  it("refuses the treasury as the recipient", () => {
    expect(Object.keys(parsePayment({ ...good, recipient: treasury }, treasury).errors!)).toEqual(["recipient"]);
  });
});

it("warns only above the cap and the balance", () => {
  const status = { config: { spend_cap: 10n }, balance: 20n } as TreasuryStatus;
  expect(amountWarnings(10n, status)).toEqual([]);
  expect(amountWarnings(11n, status)).toEqual(["overCap"]);
  expect(amountWarnings(21n, status)).toEqual(["overCap", "overBalance"]);
  expect(amountWarnings(5n, { ...status, balance: 4n })).toEqual(["overBalance"]);
});

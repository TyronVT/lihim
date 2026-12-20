import { TreasuryError, type Config } from "@lihim/treasury";
import { describe, expect, it } from "vitest";
import { treasuryCopy } from "@/lib/treasury/copy";
import { executeErrorMessage, paymentIssues, wasAlreadyExecuted } from "@/lib/treasury/execute";

const state = (remaining: bigint, balance = 1_000n) => ({
  config: { spend_cap: 100n } as Config,
  spending: { period_start: 0n, period_end: 500n, paid: 100n - remaining, remaining },
  balance,
});

describe("paymentIssues", () => {
  it.each([
    ["fits exactly", 40n, 900n, state(40n, 40n), 400n, []],
    ["waits for the next period", 41n, 900n, state(40n), 400n, [{ kind: "overCap", remaining: 40n, nextPeriod: 500n, expiresFirst: false }]],
    ["expires when the next period starts", 41n, 500n, state(40n), 400n, [{ kind: "overCap", remaining: 40n, nextPeriod: 500n, expiresFirst: true }]],
    ["can be paid in the last second", 41n, 501n, state(40n), 400n, [{ kind: "overCap", remaining: 40n, nextPeriod: 500n, expiresFirst: false }]],
    ["the period that was read is over", 100n, 900n, state(0n), 500n, []],
    ["more than the whole cap, also in a new period", 101n, 900n, state(100n), 500n, [{ kind: "overWholeCap", cap: 100n }]],
    ["not enough funds", 40n, 900n, state(40n, 39n), 400n, [{ kind: "lowBalance", balance: 39n, missing: 1n }]],
  ] as const)("%s", (_, amount, expiresAt, treasury, now, expected) => {
    expect(paymentIssues(amount, expiresAt, treasury, now)).toEqual(expected);
  });

  it("gives both reasons", () => {
    expect(paymentIssues(50n, 900n, state(40n, 10n), 400n).map(({ kind }) => kind)).toEqual(["overCap", "lowBalance"]);
  });
});

describe("a failed execute", () => {
  const { execute: t, errors } = treasuryCopy;
  const refused = (code: number) => new TreasuryError(code, "x");

  it("knows when somebody else executed first", () => {
    expect(wasAlreadyExecuted(refused(309))).toBe(true);
    expect(wasAlreadyExecuted(refused(320))).toBe(false);
    expect(wasAlreadyExecuted(new Error("309"))).toBe(false);
  });

  it.each([
    [new Error("Error(Contract, #10)"), errors.tokenBalance, true, t.noFunds],
    [refused(318), errors.contract[318], true, errors.contract[318]],
    [refused(320), errors.contract[320], false, t.changeExpired],
    [refused(302), errors.contract[302], false, t.changeRefused(errors.contract[302])],
    [refused(323), errors.contract[323], false, t.changeRefused(errors.contract[323])],
    [new Error("Failed to fetch"), errors.network, false, errors.network],
  ])("%s", (error, message, isPayment, expected) => {
    expect(executeErrorMessage(error, message, isPayment)).toBe(expected);
  });
});

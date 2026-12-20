import { Keypair, StrKey } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { treasuryCopy } from "@/lib/treasury/copy";
import { describeSettings } from "@/lib/treasury/describe";
import { amountError } from "@/lib/treasury/payment";
import { NEW_TREASURY, parseSettings, settingsWarnings, toInput, withCounts, type SettingsInput } from "@/lib/treasury/settings";

const refused = treasuryCopy.errors.contract;
const t = treasuryCopy.settings;
const accounts = Array.from({ length: 21 }, () => Keypair.random().publicKey());
const [a, b, c] = accounts as [string, string, string];
const smartWallet = StrKey.encodeContract(new Uint8Array(32).fill(7));

const input = (change: Partial<SettingsInput> = {}): SettingsInput => ({
  ...NEW_TREASURY,
  members: [a, b, c],
  threshold: "2",
  cancel_quorum: "3",
  spend_cap: "100.5",
  ...change,
});
const errorsOf = (change: Partial<SettingsInput>) => parseSettings(input(change)).errors;

describe("parseSettings", () => {
  it("returns what the contract takes", () => {
    const { settings } = parseSettings(input({ members: [` ${a} `, "", smartWallet, c] }));
    expect(settings).toEqual({
      members: [a, smartWallet, c],
      config: {
        token: NEW_TREASURY.token,
        threshold: 2,
        cancel_quorum: 3,
        spend_cap: 1_005_000_000n,
        spend_period: 604_800n,
        voting_window: 86_400n,
        reveal_window: 86_400n,
        execution_delay: 86_400n,
        expiry: 604_800n,
      },
    });
  });

  it("wants 2 to 20 different members", () => {
    expect(errorsOf({ members: [a, "", ""], threshold: "1", cancel_quorum: "1" })).toEqual({ "member-1": t.memberMissing });
    expect(errorsOf({ members: [a], threshold: "1", cancel_quorum: "1" })).toEqual({ "member-0": refused[300] });
    expect(errorsOf({ members: accounts.slice(0, 20) })).toBeNull();
    expect(errorsOf({ members: accounts })).toEqual({ "member-20": refused[300] });
    expect(errorsOf({ members: [a, b, a] })).toEqual({ "member-2": refused[301] });
    expect(errorsOf({ members: [a, b, `${c.slice(0, -1)}!`] })).toEqual({ "member-2": t.invalidMember });
  });

  it("wants quorums between 1 and the number of members", () => {
    for (const count of ["", "0", "4", "-1", "1.5", "x"]) {
      expect(errorsOf({ threshold: count })).toEqual({ threshold: t.invalidQuorum(3) });
      expect(errorsOf({ cancel_quorum: count })).toEqual({ cancel_quorum: t.invalidQuorum(3) });
    }
    expect(errorsOf({ threshold: "3", cancel_quorum: "1" })).toBeNull();
  });

  it("wants a cap above zero", () => {
    for (const spend_cap of ["", "0", "0.0", "-1", "1,00", "0.00000001"]) {
      expect(errorsOf({ spend_cap })).toEqual({ spend_cap: amountError(spend_cap) });
    }
    expect(parseSettings(input({ spend_cap: "1,000" })).settings!.config.spend_cap).toBe(1000_0000000n);
    expect(errorsOf({ spend_cap: "0.0000001" })).toBeNull();
  });

  it.each(["spend_period", "voting_window", "reveal_window", "execution_delay", "expiry"] as const)(
    "wants %s between 1 second and 365 days",
    (key) => {
      expect(errorsOf({ [key]: { count: "0", unit: "d" } })).toEqual({ [key]: refused[305] });
      expect(errorsOf({ [key]: { count: "366", unit: "d" } })).toEqual({ [key]: refused[305] });
      expect(errorsOf({ [key]: { count: "31536001", unit: "s" } })).toEqual({ [key]: refused[305] });
      expect(errorsOf({ [key]: { count: "1.5", unit: "h" } })).toEqual({ [key]: t.invalidTime });
      expect(errorsOf({ [key]: { count: "1", unit: "s" } })).toBeNull();
      expect(errorsOf({ [key]: { count: "365", unit: "d" } })).toBeNull();
    },
  );

  it("wants a contract as the token, and lists errors in the order of the form", () => {
    expect(errorsOf({ token: a })).toEqual({ token: t.invalidToken });
    const errors = parseSettings({ ...NEW_TREASURY, token: "", expiry: { count: "", unit: "d" } }).errors!;
    expect(Object.keys(errors)).toEqual(["member-0", "threshold", "cancel_quorum", "token", "spend_cap", "expiry"]);
  });
});

it("toInput gives back the same settings", () => {
  const { settings } = parseSettings(input({ voting_window: { count: "90", unit: "m" }, expiry: { count: "86401", unit: "s" } }));
  expect(toInput(settings!)).toMatchObject({ voting_window: { count: "90", unit: "m" }, expiry: { count: "86401", unit: "s" }, spend_cap: "100.5" });
  expect(parseSettings(toInput(settings!)).settings).toEqual(settings);
});

it("settingsWarnings", () => {
  const of = (change: Partial<SettingsInput>, address: string | null) => settingsWarnings(parseSettings(input(change)).settings!, address);
  expect(of({}, a)).toEqual([]);
  expect(of({}, null)).toEqual([]);
  expect(of({}, accounts[5]!)).toEqual(["notMember"]);
  expect(of({ threshold: "3", members: [a, b, smartWallet] }, a)).toEqual(["allMustApprove", "contractMember"]);
});

it("describeSettings uses plain words", () => {
  expect(describeSettings(parseSettings(input()).settings!.config, 3, "XLM").map(({ label, value }) => `${label}: ${value}`)).toEqual([
    "Approvals needed: 2 of 3 members",
    "Cancel votes needed: 3 of 3 members",
    "Spending cap: 100.5 XLM every 7 days",
    "Time to vote: 1 day",
    "Time to reveal votes: 1 day",
    "Delay after approval: 1 day",
    "Time to pay: 7 days after the delay",
  ]);
});

describe("withCounts", () => {
  const counts = (change: Partial<SettingsInput>) => {
    const { threshold, cancel_quorum } = withCounts(input(change));
    return [threshold, cancel_quorum];
  };

  it("starts with more than half of the members, and follows them until someone sets a count", () => {
    const unset = { threshold: "", cancel_quorum: "" };
    expect(counts({ ...unset, members: ["", "", ""] })).toEqual(["2", "2"]);
    expect(counts({ ...unset, members: [a, b] })).toEqual(["2", "2"]);
    expect(counts({ ...unset, members: [a, b, c, "x"] })).toEqual(["3", "3"]);
  });

  it("is never more than the members", () => {
    expect(counts({ members: [a, b, ""] })).toEqual(["2", "2"]);
    expect(counts({})).toEqual(["2", "3"]);
  });
});

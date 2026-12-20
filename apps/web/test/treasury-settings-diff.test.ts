import { NATIVE_TOKEN, type Config } from "@lihim/treasury";
import { describe, expect, it } from "vitest";
import { parseSettings, toInput } from "@/lib/treasury/settings";
import { settingsDiff } from "@/lib/treasury/settings-diff";
import { Keypair } from "@stellar/stellar-sdk";

const [a, b, c, d] = Array.from({ length: 4 }, () => Keypair.random().publicKey()) as [string, string, string, string];
const config: Config = {
  token: NATIVE_TOKEN,
  threshold: 2,
  cancel_quorum: 2,
  spend_cap: 1_005_000_001n,
  spend_period: 604_800n,
  voting_window: 86_401n,
  reveal_window: 90n,
  execution_delay: 3_600n,
  expiry: 31_536_000n,
};
const now = { members: [a, b, c], config };
const none = { settings: [], members: [] };

describe("settingsDiff", () => {
  it("finds no change when the form is sent as it was filled in", () => {
    expect(settingsDiff(now, parseSettings(toInput(now)).settings!, "XLM")).toEqual(none);
  });

  it("does not count the order of the members", () => {
    expect(settingsDiff(now, { members: [c, a, b], config }, "XLM")).toEqual(none);
  });

  it("finds a change of one second or of the smallest amount", () => {
    const next = { ...config, spend_cap: config.spend_cap + 1n, voting_window: config.voting_window + 1n };
    expect(settingsDiff(now, { members: now.members, config: next }, "XLM").settings.map((row) => row.key)).toEqual([
      "spend_cap",
      "voting_window",
    ]);
  });

  it("lists a replaced member, and the vote counts when the group gets smaller", () => {
    expect(settingsDiff(now, { members: [a, d, c], config }, "XLM")).toEqual({
      settings: [],
      members: [
        { member: d, change: "added" },
        { member: b, change: "removed" },
      ],
    });
    expect(settingsDiff(now, { members: [a, b], config }, "XLM").settings).toMatchObject([
      { key: "threshold", old: "2 of 3 members", value: "2 of 2 members" },
      { key: "cancel_quorum", old: "2 of 3 members", value: "2 of 2 members" },
    ]);
  });
});

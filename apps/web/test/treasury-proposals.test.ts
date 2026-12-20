import { describe, expect, it } from "vitest";
import { actionsFor, parseProposalId, whyNoAction, type AccountVotes } from "@/lib/treasury/proposals";

const times = { voting_ends: 100n, reveal_ends: 200n };
const none: AccountVotes = { vote: undefined, votedToCancel: false };
const sealed: AccountVotes = { vote: { tag: "Committed", values: [new Uint8Array(32)] }, votedToCancel: false };
const opened: AccountVotes = { vote: { tag: "Revealed", values: [true] }, votedToCancel: false };
const member = (votes: AccountVotes) => ({ isMember: true, votes });

describe("actionsFor", () => {
  it.each([
    ["no wallet", "Executable", null, 250n, []],
    ["a member who has not voted", "Voting", member(none), 50n, ["vote"]],
    ["a vote cannot change", "Voting", member(sealed), 50n, []],
    ["voting ended since the last read", "Voting", member(none), 100n, []],
    ["not a member", "Voting", { isMember: false, votes: none }, 50n, []],
    ["reveal", "Revealing", member(sealed), 100n, ["reveal"]],
    ["nothing to reveal", "Revealing", member(none), 150n, []],
    ["already revealed", "Revealing", member(opened), 150n, []],
    ["reveal deadline passed", "Rejected", member(sealed), 200n, []],
    ["approver can cancel", "Approved", member(opened), 150n, ["cancel"]],
    ["late reveal comes second", "Approved", member(sealed), 150n, ["cancel", "reveal"]],
    ["already voted to cancel", "Approved", member({ ...opened, votedToCancel: true }), 150n, []],
    ["anyone can execute", "Executable", { isMember: false, votes: none }, 300n, ["execute"]],
    ["cancelled", "Cancelled", member(opened), 300n, []],
  ] as const)("%s", (_, phase, account, now, expected) => {
    expect(actionsFor({ ...times, phase }, account, now)).toEqual(expected);
  });
});

describe("whyNoAction", () => {
  it.each([
    ["Voting", { isMember: false, votes: none }, "notMember"],
    ["Voting", member(sealed), "sealed"],
    ["Revealing", member(none), "didNotVote"],
    ["Revealing", member(opened), "revealed"],
    ["Approved", member({ ...opened, votedToCancel: true }), "votedToCancel"],
  ] as const)("%s %#", (phase, account, expected) => {
    expect(actionsFor({ ...times, phase }, account, phase === "Voting" ? 50n : 150n)).toEqual([]);
    expect(whyNoAction(phase, account)).toBe(expected);
  });
});

describe("parseProposalId", () => {
  it.each([
    ["1", 1n],
    ["18446744073709551615", (1n << 64n) - 1n],
    ["18446744073709551616", null],
    ["99999999999999999999", null],
    ["0", null],
    ["01", null],
    ["-1", null],
    ["1.0", null],
    ["1e3", null],
    ["0x1", null],
    [" 1", null],
    ["1\n", null],
    ["", null],
    ["abc", null],
  ])("%j", (text, expected) => {
    expect(parseProposalId(text)).toBe(expected);
  });
});

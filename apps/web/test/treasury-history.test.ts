import type { TreasuryEvent } from "@lihim/treasury";
import { expect, test } from "vitest";
import { describeEvent, missingActivity } from "@/lib/treasury/history";

const meta = { ledger: 1, at: "2026-12-18T11:54:20Z", txHash: "ab" };
const WHO = `G${"A".repeat(51)}WXYZ`;
const contractId = "CTREASURY";
const deposit = (amount: bigint) => ({ ...meta, type: "deposit", from: WHO, amount }) as TreasuryEvent;
const proposed = (id: bigint) =>
  ({ ...meta, type: "proposed", id, proposer: WHO, recipient: WHO, amount: 5n, memo_hash: new Uint8Array(32), voting_ends: 0n }) as TreasuryEvent;
const executed = (id: bigint, recipient = WHO) => ({ ...meta, type: "executed", id, recipient, amount: 5n }) as TreasuryEvent;

test("a complete history misses nothing", () => {
  expect(missingActivity([], { contractId, balance: 0n, proposalCount: 0n })).toBeNull();
  const events = [deposit(20n), proposed(1n), executed(1n), proposed(2n), executed(2n, contractId)];
  expect(missingActivity(events, { contractId, balance: 15n, proposalCount: 2n })).toBeNull();
});

test("a first proposal that is not in the list means older activity is gone", () => {
  expect(missingActivity([proposed(2n)], { contractId, balance: 0n, proposalCount: 2n })).toBe("truncated");
  expect(missingActivity([], { contractId, balance: 9n, proposalCount: 1n })).toBe("truncated");
});

test("more balance than the events add up to means that some funds are not in the list", () => {
  expect(missingActivity([deposit(20n)], { contractId, balance: 21n, proposalCount: 0n })).toBe("funds");
});

test("every event type has its own sentence, and an unknown one does not break", () => {
  const rest = [
    { type: "proposed_config", id: 2n, proposer: WHO, members: [], config: {}, memo_hash: new Uint8Array(32), voting_ends: 0n },
    { type: "committed", id: 2n, member: WHO, commits: 1 },
    { type: "revealed", id: 2n, member: WHO, approve: false },
    { type: "approved", id: 2n, approvals: 1 },
    { type: "cancel_vote", id: 2n, member: WHO, cancels: 1 },
    { type: "cancelled", id: 2n, cancels: 2 },
    { type: "config_changed", id: 2n, members: [], config: {} },
    { type: "unknown", topics: ["later"], data: null },
  ].map((event) => ({ ...meta, ...event }) as unknown as TreasuryEvent);
  const sentences = [deposit(25_000_000n), proposed(1n), executed(1n), ...rest].map((event) => describeEvent(event, "XLM"));
  expect(new Set(sentences).size).toBe(11);
  expect(sentences[0]).toBe("GAAA…WXYZ deposited 2.5 XLM.");
  expect(describeEvent(deposit(12_345_678_901_234_567n), "XLM")).toBe("GAAA…WXYZ deposited 1,234,567,890.1234567 XLM.");
});

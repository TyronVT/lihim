import type { ProposalState } from "@lihim/treasury";
import { expect, test } from "vitest";
import { newestIds, readNewest, sortForViewer, type ProposalRow } from "@/lib/treasury/proposal-list";

const row = (id: bigint, phase: ProposalState["phase"], vote?: "Committed"): ProposalRow => ({
  id,
  proposal: { id, phase, voting_ends: 100n, reveal_ends: 200n, executable_from: 300n, expires_at: 400n } as ProposalState,
  votes: { vote: vote && { tag: vote, values: [new Uint8Array(32)] }, votedToCancel: false },
});
const rows = [row(4n, "Voting", "Committed"), { id: 3n, proposal: null }, row(2n, "Voting"), row(1n, "Executed")];
const treasury = { balance: 50n, config: { spend_cap: 100n }, spending: { remaining: 40n, period_end: 1_000n } } as Parameters<typeof sortForViewer>[2];
const member = { address: "G", isMember: true };
const sorted = (rows: ProposalRow[], viewer: typeof member | null, now = 50n) => {
  const { tasks, others } = sortForViewer(rows, viewer, treasury, now);
  return { tasks: tasks.map(({ proposal, action }) => [proposal.id, action]), others: others.map(({ row: { id }, mark }) => (mark ? [id, mark] : id)) };
};
const payment = (id: bigint, amount: bigint): ProposalRow => {
  const { proposal, votes } = row(id, "Executable") as Extract<ProposalRow, { votes: unknown }>;
  return { id, votes, proposal: { ...proposal, kind: { tag: "Payment", values: [{ recipient: "G", amount }] } } as ProposalState };
};

test("ids run from the newest down to 1", () => {
  expect(newestIds(3n, 10)).toEqual([3n, 2n, 1n]);
  expect(newestIds(12n, 2)).toEqual([12n, 11n]);
  expect(newestIds(0n, 10)).toEqual([]);
});

test("what waits for the member is apart, and the rest stays newest first", () => {
  expect(sorted(rows, member)).toEqual({ tasks: [[2n, "vote"]], others: [4n, 3n, 1n] });
  expect(sorted(rows, member, 150n)).toEqual({ tasks: [[4n, "reveal"]], others: [3n, 2n, 1n] });
});

test("the most urgent task is first", () => {
  const late = row(5n, "Voting");
  late.proposal!.voting_ends = 900n;
  expect(sorted([late, payment(3n, 5n), row(2n, "Voting")], member).tasks).toEqual([
    [2n, "vote"],
    [3n, "execute"],
    [5n, "vote"],
  ]);
});

test("a payment that the contract would refuse, and a vote to cancel, are not tasks", () => {
  expect(sorted([payment(4n, 101n), payment(3n, 41n), payment(2n, 40n), row(1n, "Approved")], member)).toEqual({
    tasks: [[2n, "execute"]],
    others: [[4n, "overCap"], [3n, "overCap"], [1n, "canCancel"]],
  });
  const { others } = sortForViewer([payment(1n, 30n)], member, { ...treasury, balance: 20n }, 50n);
  expect(others).toMatchObject([{ mark: "lowBalance" }]);
});

test("with no wallet there are no tasks, and an account that is not a member can only pay", () => {
  expect(sorted(rows, null)).toEqual({ tasks: [], others: [4n, 3n, 2n, 1n] });
  expect(sorted([payment(5n, 1n), ...rows], { ...member, isMember: false })).toEqual({ tasks: [[5n, "execute"]], others: [4n, 3n, 2n, 1n] });
});

test("older pages are read while the last one has an open proposal", async () => {
  const pages: bigint[][] = [];
  const read = (open: (id: bigint) => boolean, count: bigint) =>
    readNewest(count, 10, async (ids) => (pages.push(ids), ids), open).then((ids) => [ids.length, pages.splice(0).length]);

  expect(await read((id) => id > 15n, 40n)).toEqual([40, 4]); // 40-31, 30-21, 20-11 (has 16), 10-1
  expect(await read((id) => id > 35n, 40n)).toEqual([20, 2]);
  expect(await read(() => false, 40n)).toEqual([10, 1]);
  expect(await read(() => true, 12n)).toEqual([12, 2]);
  expect(await read(() => true, 1000n)).toEqual([50, 5]);
});

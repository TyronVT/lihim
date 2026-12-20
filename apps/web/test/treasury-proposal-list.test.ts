import type { ProposalState } from "@lihim/treasury";
import { expect, test } from "vitest";
import { arrange, newestIds, type ProposalRow } from "@/lib/treasury/proposal-list";

const row = (id: bigint, phase: ProposalState["phase"], vote?: "Committed"): ProposalRow => ({
  id,
  proposal: { id, phase, voting_ends: 100n, reveal_ends: 200n, executable_from: 300n, expires_at: 400n } as ProposalState,
  votes: { vote: vote && { tag: vote, values: [new Uint8Array(32)] }, votedToCancel: false },
});
const rows = [row(4n, "Voting", "Committed"), { id: 3n, proposal: null }, row(2n, "Voting"), row(1n, "Executed")];
const order = (...args: Parameters<typeof arrange>) => arrange(...args).map(({ row: { id }, action }) => [id, action]);

test("ids run from the newest down to 1", () => {
  expect(newestIds(3n, 10)).toEqual([3n, 2n, 1n]);
  expect(newestIds(12n, 2)).toEqual([12n, 11n]);
  expect(newestIds(0n, 10)).toEqual([]);
});

test("proposals that wait for the member come first, and the rest stay newest first", () => {
  expect(order(rows, { address: "G", isMember: true }, 50n)).toEqual([
    [2n, "vote"],
    [4n, undefined],
    [3n, undefined],
    [1n, undefined],
  ]);
});

test("with no wallet, and for an account that is not a member, the list is newest first", () => {
  const plain = [4n, 3n, 2n, 1n].map((id) => [id, undefined]);
  expect(order(rows, null, 50n)).toEqual(plain);
  expect(order(rows, { address: "G", isMember: false }, 50n)).toEqual(plain);
});

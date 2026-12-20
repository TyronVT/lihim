import type { ProposalState } from "@lihim/treasury";
import { expect, test } from "vitest";
import { arrange, newestIds, readNewest, type ProposalRow } from "@/lib/treasury/proposal-list";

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

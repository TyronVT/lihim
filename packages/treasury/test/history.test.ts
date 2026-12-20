import { nativeToScVal, xdr, type rpc } from "@stellar/stellar-sdk";
import { describe, expect, it, vi } from "vitest";
import { getHistory, type HistoryOptions } from "../src/history.js";
import { ALICE, BOB, CONFIG, CONTRACT } from "./fake-rpc.js";

const A = ALICE.publicKey();
const B = BOB.publicKey();
const HASH = new Uint8Array(32).fill(7);

const sym = (v: string) => nativeToScVal(v, { type: "symbol" });
const addr = (v: string) => nativeToScVal(v, { type: "address" });
const u32 = (v: number) => nativeToScVal(v, { type: "u32" });
const u64 = (v: bigint) => nativeToScVal(v, { type: "u64" });
const i128 = (v: bigint) => nativeToScVal(v, { type: "i128" });
const vec = (...v: xdr.ScVal[]) => xdr.ScVal.scvVec(v);
const config = nativeToScVal(CONFIG, {
  type: {
    token: ["symbol", "address"], threshold: ["symbol", "u32"], cancel_quorum: ["symbol", "u32"],
    spend_cap: ["symbol", "i128"], spend_period: ["symbol", "u64"], voting_window: ["symbol", "u64"],
    reveal_window: ["symbol", "u64"], execution_delay: ["symbol", "u64"], expiry: ["symbol", "u64"],
  },
});

type Emitted = { ledger: number; topic: xdr.ScVal[]; value: xdr.ScVal };
const approved = (ledger: number, id: bigint): Emitted => ({
  ledger, topic: [sym("approved"), u64(id)], value: vec(u32(2)),
});

const SCAN = 10;
const MAX = 4294967295n;
const cursorAt = (ledger: number, low: bigint, event: bigint) =>
  `${String((BigInt(ledger) << 32n) + low).padStart(19, "0")}-${String(event).padStart(10, "0")}`;

/** getEvents as Testnet's RPC (v30) behaves, but scanning 10 ledgers per request instead of 10,000. */
class FakeEvents {
  constructor(readonly emitted: Emitted[], public oldest = 100, public latest = 150) {}

  getHealth = vi.fn(async () => ({ oldestLedger: this.oldest, latestLedger: this.latest }));

  getEvents = vi.fn(async ({ startLedger, cursor, limit }: any) => {
    const start = startLedger ?? Number(BigInt(cursor.split("-")[0]) >> 32n);
    if (start < this.oldest || start > this.latest) {
      throw { code: -32600, message: `startLedger must be within the ledger range: ${this.oldest} - ${this.latest}` };
    }
    const end = Math.min(this.latest, start + SCAN - 1);
    const events = this.emitted
      .map((e, i) => ({
        ...e, id: cursorAt(e.ledger, 4096n, BigInt(i)), txHash: `tx-${i}`, ledgerClosedAt: "2026-12-15T09:00:00Z",
      }))
      .filter((e) => e.ledger >= start && e.ledger <= end && (!cursor || e.id > cursor))
      .slice(0, limit);
    return {
      events, cursor: events.length === limit ? events.at(-1)!.id : cursorAt(end, MAX, MAX),
      oldestLedger: this.oldest, latestLedger: this.latest,
    };
  });

  history(options: HistoryOptions = {}) {
    return getHistory(this as unknown as rpc.Server, CONTRACT, options);
  }
}

const ids = (h: { events: object[] }) => h.events.map((e) => ("id" in e ? e.id : undefined));

describe("recent treasury events through getEvents (SOW SDK capability 3)", () => {
  it.each<[string, xdr.ScVal, xdr.ScVal[], object]>([
    ["deposit", addr(A), [i128(50n)], { from: A, amount: 50n }],
    ["proposed", u64(1n), [addr(A), addr(B), i128(5n), nativeToScVal(HASH), u64(1060n)],
      { id: 1n, proposer: A, recipient: B, amount: 5n, memo_hash: HASH, voting_ends: 1060n }],
    ["proposed_config", u64(2n), [addr(A), vec(addr(A), addr(B)), config, nativeToScVal(HASH), u64(1060n)],
      { id: 2n, proposer: A, members: [A, B], config: CONFIG, memo_hash: HASH, voting_ends: 1060n }],
    ["committed", u64(1n), [addr(A), u32(1)], { id: 1n, member: A, commits: 1 }],
    ["revealed", u64(1n), [addr(A), nativeToScVal(false)], { id: 1n, member: A, approve: false }],
    ["approved", u64(1n), [u32(2)], { id: 1n, approvals: 2 }],
    ["cancel_vote", u64(1n), [addr(B), u32(1)], { id: 1n, member: B, cancels: 1 }],
    ["cancelled", u64(1n), [u32(1)], { id: 1n, cancels: 1 }],
    ["executed", u64(1n), [addr(B), i128(5n)], { id: 1n, recipient: B, amount: 5n }],
    ["config_changed", u64(2n), [vec(addr(A), addr(B)), config], { id: 2n, members: [A, B], config: CONFIG }],
  ])("decodes %s", async (type, topic, data, fields) => {
    const fake = new FakeEvents([{ ledger: 105, topic: [sym(type), topic], value: vec(...data) }]);
    const { events } = await fake.history();
    expect(events).toEqual([{ type, ledger: 105, at: "2026-12-15T09:00:00Z", txHash: "tx-0", ...fields }]);
  });

  it("returns an event it does not know undecoded, next to the ones it does", async () => {
    const fake = new FakeEvents([
      { ledger: 104, topic: [sym("constructor"), u64(1n)], value: xdr.ScVal.scvVoid() },
      { ledger: 105, topic: [sym("approved"), u64(1n)], value: vec(u32(2), u32(3)) },
      approved(106, 1n),
    ]);
    expect((await fake.history()).events).toMatchObject([
      { type: "unknown", topics: ["constructor", 1n], data: null },
      { type: "unknown", topics: ["approved", 1n], data: [2, 3] },
      { type: "approved", id: 1n },
    ]);
  });

  it("asks only for this contract's own events", async () => {
    const fake = new FakeEvents([]);
    await fake.history();
    expect(fake.getEvents.mock.calls[0]![0].filters).toEqual([{ type: "contract", contractIds: [CONTRACT] }]);
  });

  it("reads past empty pages up to the latest ledger, then stops", async () => {
    const fake = new FakeEvents([approved(101, 1n), approved(138, 2n), approved(150, 3n)]);
    const history = await fake.history();
    expect(ids(history)).toEqual([1n, 2n, 3n]);
    expect(history).toMatchObject({ oldestLedger: 100, latestLedger: 150, truncated: false });
    expect(history.cursor).toBeUndefined();
    expect(fake.getEvents).toHaveBeenCalledTimes(6);
  });

  it("stops at the limit and resumes from the cursor with no gap and no repeat", async () => {
    // Several events share a ledger, and the last one is in the latest ledger.
    const ledgers = [101, 120, 120, 120, 149, 150, 150];
    const fake = new FakeEvents(ledgers.map((ledger, i) => approved(ledger, BigInt(i))));
    for (const limit of [1, 2, 3, 7]) {
      const seen: unknown[] = [];
      let cursor: string | undefined;
      do {
        const page = await fake.history({ limit, cursor });
        expect(page.events.length).toBeLessThanOrEqual(limit);
        seen.push(...ids(page));
        cursor = page.cursor;
      } while (cursor);
      expect(seen).toEqual([0n, 1n, 2n, 3n, 4n, 5n, 6n]);
    }
    await expect(fake.history({ limit: 0 })).rejects.toThrow("limit must be a whole number");
  });

  it("starts at the oldest ledger and says so when startLedger is past retention", async () => {
    const fake = new FakeEvents([approved(90, 1n), approved(110, 2n)]);
    const history = await fake.history({ startLedger: 80 });
    expect(ids(history)).toEqual([2n]);
    expect(history).toMatchObject({ truncated: true, oldestLedger: 100 });
    expect(await fake.history({ startLedger: 100 })).toMatchObject({ truncated: false });
  });

  it("tries again when the oldest ledger is dropped before it can be read", async () => {
    const fake = new FakeEvents([approved(110, 1n)]);
    fake.getHealth.mockImplementationOnce(async () => ({ oldestLedger: 99, latestLedger: 149 }));
    expect(ids(await fake.history())).toEqual([1n]);

    fake.getHealth.mockImplementationOnce(async () => ({ oldestLedger: 99, latestLedger: 149 }));
    expect(await fake.history({ startLedger: 99 })).toMatchObject({ truncated: true });
  });

  it("returns nothing when startLedger has not happened yet", async () => {
    const fake = new FakeEvents([approved(150, 1n)]);
    expect(await fake.history({ startLedger: 151 })).toEqual({
      events: [], oldestLedger: 100, latestLedger: 150, truncated: false,
    });
  });

  it("reports an expired or invalid cursor instead of an empty list", async () => {
    const fake = new FakeEvents([approved(101, 1n), approved(102, 2n)]);
    const { cursor } = await fake.history({ limit: 1 });
    fake.oldest = 102;
    await expect(fake.history({ cursor })).rejects.toThrow("the cursor has expired: it points to ledger 101");
    // The same, when it expires between the two requests.
    fake.getHealth.mockImplementationOnce(async () => ({ oldestLedger: 101, latestLedger: 150 }));
    await expect(fake.history({ cursor })).rejects.toThrow("the cursor has expired");
    await expect(fake.history({ cursor: "abc" })).rejects.toThrow('"abc" is not a history cursor');
  });

  it("passes on any other RPC failure as an Error", async () => {
    const fake = new FakeEvents([]);
    fake.getEvents.mockRejectedValue({ code: -32603, message: "internal error" });
    const call = fake.history();
    await expect(call).rejects.toThrow(Error);
    await expect(call).rejects.toThrow("from ledger 100: internal error");
    expect(fake.getEvents).toHaveBeenCalledTimes(1);
  });
});

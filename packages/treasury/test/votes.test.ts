import { rpc } from "@stellar/stellar-sdk";
import { describe, expect, it, vi } from "vitest";
import vectors from "../../../contracts/lihim-treasury/test-vectors/commitment.json";
import {
  LostSaltError, commitVote, computeCommitment, randomSalt, revealVote, type SealedVote, type VoteStore,
} from "../src/votes.js";
import { ALICE, BOB, CONTRACT, FakeRpc, PROPOSAL, refuse } from "./fake-rpc.js";

const ok = () => undefined;
const me = ALICE.publicKey();
const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString("hex");
const sealed = (approve: boolean, fill: number): SealedVote => ({
  contractId: CONTRACT, proposalId: 1n, member: me, approve, salt: new Uint8Array(32).fill(fill),
});
const proposal = () => ({ ...PROPOSAL, status: { tag: "Revealing" } });
const committed = (vote: SealedVote) => () => ({ tag: "Committed", values: [computeCommitment(vote)] });

class MemoryStore implements VoteStore {
  constructor(readonly votes: SealedVote[] = []) {}
  async add(vote: SealedVote) {
    this.votes.push(vote);
  }
  async list() {
    return this.votes;
  }
}

describe("commitment and salt helpers (SOW SDK capability 2)", () => {
  it.each(vectors.vectors)("reproduces the contract's test vector $commitment", (v) => {
    const salt = Uint8Array.from(Buffer.from(v.salt, "hex"));
    const vote = { proposalId: BigInt(v.proposal_id), member: v.member, approve: v.approve, salt };
    expect(hex(computeCommitment(vote))).toBe(v.commitment);
  });

  it("refuses a salt that is not 32 bytes and an id that is not a u64", () => {
    expect(() => computeCommitment({ ...sealed(true, 1), salt: new Uint8Array(31) })).toThrow("must be 32 bytes");
    expect(() => computeCommitment({ ...sealed(true, 1), proposalId: 1n << 64n })).toThrow("out of range");
  });

  it("makes a different 32-byte salt each time, from the system's secure random source", () => {
    const random = vi.spyOn(globalThis.crypto, "getRandomValues");
    const salts = Array.from({ length: 50 }, randomSalt);
    expect(salts.every((salt) => salt.length === 32)).toBe(true);
    expect(new Set(salts.map(hex)).size).toBe(50);
    expect(random).toHaveBeenCalledTimes(50);
    random.mockRestore();
  });

  it("saves the vote before it sends the commitment, and sends no salt", async () => {
    const fake = new FakeRpc({ commit: ok });
    const store = new MemoryStore();
    const sentWhenSaved: number[] = [];
    const add = store.add.bind(store);
    store.add = async (vote) => {
      sentWhenSaved.push(fake.sent.length);
      await add(vote);
    };

    const { hash } = await commitVote(fake.client(ALICE), store, { member: me, proposalId: 1n, approve: true });

    expect(hash).toBe("hash-1");
    expect(sentWhenSaved).toEqual([0]);
    const saved = store.votes[0]!;
    expect(saved).toMatchObject({ contractId: CONTRACT, proposalId: 1n, member: me, approve: true });
    expect(fake.sent.map(({ fn, args }) => [fn, args])).toEqual([["commit", [me, 1n, computeCommitment(saved)]]]);
    expect(Buffer.from(fake.sent[0]!.tx.toXDR(), "base64").includes(saved.salt)).toBe(false);
  });

  it("keeps every salt when sending fails and the member commits again", async () => {
    const fake = new FakeRpc({ commit: ok });
    fake.sendTransaction = async () => {
      throw new Error("network down");
    };
    const store = new MemoryStore();
    const vote = { member: me, proposalId: 1n, approve: true };
    await expect(commitVote(fake.client(ALICE), store, vote)).rejects.toThrow("network down");
    await expect(commitVote(fake.client(ALICE), store, vote)).rejects.toThrow("network down");
    expect(new Set(store.votes.map(({ salt }) => hex(salt))).size).toBe(2);
  });

  it("sends nothing when the vote cannot be saved", async () => {
    const fake = new FakeRpc({ commit: ok });
    const store = new MemoryStore();
    store.add = async () => {
      throw new Error("disk full");
    };
    const call = commitVote(fake.client(ALICE), store, { member: me, proposalId: 1n, approve: true });
    await expect(call).rejects.toThrow("disk full");
    expect(fake.sent).toEqual([]);
  });

  it("saves and sends nothing when the contract refuses the commit", async () => {
    const fake = new FakeRpc({ commit: () => refuse(310) });
    const store = new MemoryStore();
    const call = commitVote(fake.client(ALICE), store, { member: me, proposalId: 1n, approve: true });
    await expect(call).rejects.toMatchObject({ reason: "AlreadyCommitted" });
    expect(store.votes).toEqual([]);
    expect(fake.sent).toEqual([]);
  });

  it("reveals the saved vote that matches the commitment on-chain", async () => {
    const landed = sealed(false, 2);
    const fake = new FakeRpc({ proposal, vote: committed(landed), reveal: ok });
    const store = new MemoryStore([sealed(true, 1), landed, sealed(true, 3)]);
    const revealed = await revealVote(fake.client(ALICE), store, { member: me, proposalId: 1n });
    expect(revealed).toMatchObject({ approve: false, hash: "hash-1" });
    expect(fake.sent.map(({ fn, args }) => [fn, args])).toEqual([["reveal", [me, 1n, false, landed.salt]]]);
  });

  it("says a lost salt means an abstention, and shows no other salt", async () => {
    const fake = new FakeRpc({ proposal, vote: committed(sealed(true, 1)), reveal: ok });
    const other = sealed(true, 2);
    const error = await revealVote(fake.client(ALICE), new MemoryStore([other]), { member: me, proposalId: 1n }).catch((e) => e);
    expect(error).toBeInstanceOf(LostSaltError);
    expect(error.message).toContain("count as an abstention");
    expect(error.message).toContain("another machine");
    expect(error.message).not.toContain(hex(other.salt));
    expect(fake.sent).toEqual([]);
  });

  it.each([
    ["NotCommitted", 314, null],
    ["AlreadyRevealed", 315, { tag: "Revealed", values: [true] }],
  ])("reports %s, not a lost salt, when there is nothing to reveal", async (reason, code, vote) => {
    const t = new FakeRpc({ proposal, vote: () => vote }).client(ALICE);
    const call = revealVote(t, new MemoryStore(), { member: me, proposalId: 1n });
    await expect(call).rejects.toMatchObject({ name: "TreasuryError", code, reason });
  });

  it.each([
    ["before voting closes", "RevealNotOpen", { ...PROPOSAL, status: { tag: "Voting" } }, 1059n],
    ["after the reveal window", "RevealClosed", { ...PROPOSAL, status: { tag: "Rejected" } }, 1120n],
  ])("shows the RPC neither the choice nor the salt %s", async (_, reason, state, closeTime) => {
    const vote = sealed(true, 1);
    const called: string[] = [];
    const fake = new FakeRpc({ proposal: () => state, vote: committed(vote), reveal: () => void called.push("reveal") });
    fake.closeTime = closeTime;
    const call = revealVote(fake.client(ALICE), new MemoryStore([vote]), { member: me, proposalId: 1n });
    await expect(call).rejects.toMatchObject({ reason });
    expect(called).toEqual([]);
  });

  it("passes on the contract's refusal of a reveal", async () => {
    const vote = sealed(true, 1);
    const fake = new FakeRpc({ proposal, vote: committed(vote), reveal: () => refuse(312) });
    const call = revealVote(fake.client(ALICE), new MemoryStore([vote]), { member: me, proposalId: 1n });
    await expect(call).rejects.toMatchObject({ reason: "RevealNotOpen" });
  });

  it("keeps the salt out of an error that quotes the call's arguments", async () => {
    const vote = sealed(true, 0xab);
    const fake = new FakeRpc({ proposal, vote: committed(vote), reveal: ok });
    const simulate = fake.simulateTransaction.bind(fake);
    let calls = 0;
    fake.simulateTransaction = (async (tx: Parameters<typeof simulate>[0]) => {
      const answer = await simulate(tx);
      if (++calls <= 2) return answer; // the reads of the proposal and the vote
      const error = `HostError: Error(Auth, InvalidAction)\ndata:[reveal, 1, true, Bytes(${hex(vote.salt)})]`;
      return { id: "1", latestLedger: 10, events: [], _parsed: true, error } satisfies rpc.Api.SimulateTransactionErrorResponse;
    }) as typeof fake.simulateTransaction;
    const error = await revealVote(fake.client(ALICE), new MemoryStore([vote]), { member: me, proposalId: 1n }).catch((e) => e);
    expect(error.message).toContain("InvalidAction");
    expect(`${error.message}${error.stack}`).not.toContain(hex(vote.salt));
  });

  it("binds the commitment to the member", () => {
    const vote = sealed(true, 1);
    expect(computeCommitment({ ...vote, member: BOB.publicKey() })).not.toEqual(computeCommitment(vote));
  });
});

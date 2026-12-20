import { IDBFactory, IDBKeyRange, IDBObjectStore } from "fake-indexeddb";
import { commitVote, computeCommitment, type SealedVote } from "@lihim/treasury";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BackupError, backupText, parseBackup } from "@/lib/treasury/vote-backup";
import { VoteNotSavedError, findSavedVote, toHex, voteStore } from "@/lib/treasury/vote-store";

const contractId = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const member = "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7";
const vote = (fill: number, approve = true, proposalId = 1n): SealedVote => ({
  contractId,
  proposalId,
  member,
  approve,
  salt: new Uint8Array(32).fill(fill),
});
const commitmentOf = (v: SealedVote) => toHex(computeCommitment(v));
const key = { contractId, proposalId: 1n, member };

beforeEach(() => {
  vi.restoreAllMocks();
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.stubGlobal("IDBKeyRange", IDBKeyRange);
});

describe("voteStore", () => {
  it("keeps two votes for one proposal and member, and finds the one that the contract has", async () => {
    const [first, second] = [vote(1, true), vote(2, false)];
    await voteStore.add(first);
    await voteStore.add(second);
    await voteStore.add(vote(3, true, 10n));
    expect(await voteStore.list(key)).toHaveLength(2);
    expect(await voteStore.list(key)).toEqual(expect.arrayContaining([first, second]));
    expect(await voteStore.list({ ...key, proposalId: 10n })).toEqual([vote(3, true, 10n)]);
    expect(await voteStore.list({ ...key, proposalId: 2n })).toEqual([]);
    expect(await findSavedVote(key, commitmentOf(second))).toEqual(second);
    expect(await findSavedVote(key, commitmentOf(vote(9)))).toBeNull();
  });

  it("asks the browser to keep the storage, and does not wait for the answer", async () => {
    const persist = vi.fn(() => new Promise<boolean>(() => {}));
    vi.stubGlobal("navigator", { storage: { persist } });
    await voteStore.add(vote(1));
    vi.unstubAllGlobals();
    expect(persist).toHaveBeenCalledOnce();
  });

  it("does not write over a vote that is there", async () => {
    await voteStore.add(vote(1));
    await expect(voteStore.add(vote(1))).rejects.toThrow(VoteNotSavedError);
    expect(await voteStore.list(key)).toEqual([vote(1)]);
  });

  it("waits for the end of the write and not for the request", async () => {
    const open = vi.spyOn(IDBObjectStore.prototype, "add").mockImplementation(function (this: IDBObjectStore, value) {
      open.mockRestore();
      const request = this.add(value);
      request.addEventListener("success", () => this.transaction.abort()); // as when the disk is full
      return request;
    });
    await expect(voteStore.add(vote(1))).rejects.toThrow(VoteNotSavedError);
    expect(await voteStore.list(key)).toEqual([]);
  });

  it("refuses when the browser has no storage", async () => {
    vi.stubGlobal("indexedDB", { open: () => { throw new DOMException("no", "SecurityError"); } });
    await expect(voteStore.add(vote(1))).rejects.toThrow(VoteNotSavedError);
    await expect(voteStore.list(key)).rejects.toThrow();
  });

  it("stops commitVote before the signature if the vote is not saved", async () => {
    vi.stubGlobal("indexedDB", { open: () => { throw new DOMException("no", "QuotaExceededError"); } });
    const signAndSend = vi.fn();
    const treasury = { options: { contractId }, commit: async () => ({ result: undefined, signAndSend }) };
    await expect(commitVote(treasury as never, voteStore, { member, proposalId: 1n, approve: true })).rejects.toThrow(VoteNotSavedError);
    expect(signAndSend).not.toHaveBeenCalled();
  });
});

describe("parseBackup", () => {
  const saved = vote(7);
  const expected = { ...key, commitment: commitmentOf(saved) };
  const file = JSON.parse(backupText(saved));
  const reasonOf = (text: string, wanted = expected) => {
    try {
      parseBackup(text, wanted);
    } catch (error) {
      expect(error).toBeInstanceOf(BackupError);
      expect((error as Error).message).not.toContain(file.salt);
      return (error as BackupError).reason;
    }
  };
  const changed = (changes: object) => JSON.stringify({ ...file, ...changes });

  it("gives back the vote, also from a file of the CLI", () => {
    expect(parseBackup(backupText(saved), expected)).toEqual(saved);
    expect(parseBackup(changed({ format: undefined, version: undefined }), expected)).toEqual(saved);
  });

  it("refuses a file for another treasury, proposal, member or vote", () => {
    expect(reasonOf(backupText(saved), { ...expected, contractId: `C${"A".repeat(55)}` })).toBe("otherTreasury");
    expect(reasonOf(backupText(saved), { ...expected, proposalId: 2n })).toBe("otherProposal");
    expect(reasonOf(backupText(saved), { ...expected, member: `G${"A".repeat(55)}` })).toBe("otherMember");
    expect(reasonOf(backupText(vote(8)))).toBe("otherVote");
    expect(reasonOf(changed({ approve: false }))).toBe("otherVote");
  });

  it("refuses everything that is not a backup", () => {
    const salt = file.salt as string;
    for (const text of ["", `{"salt":"${salt}"`, "null", "[]", "7", "{}"]) expect(reasonOf(text)).toBe("invalid");
    for (const change of [{ version: 2 }, { format: "x" }, { approve: 1 }, { proposalId: 1 }, { salt: salt.slice(2) }, { salt: "zz".repeat(32) }]) {
      expect(reasonOf(changed(change))).toBe("invalid");
    }
  });
});

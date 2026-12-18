import { Keypair, Networks, xdr } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { LihimTreasury, TreasuryError, resultOf, send } from "../src/client.js";
import { ALICE, BOB, CONFIG, CONTRACT, FakeRpc, PROPOSAL, refuse } from "./fake-rpc.js";

const ok = () => undefined;

describe("typed contract client (SOW SDK capability 1)", () => {
  it("has a typed, correctly encoded method for every call a member makes", async () => {
    const fake = new FakeRpc({
      deposit: ok, propose: () => 1n, propose_config: () => 2n, commit: ok, reveal: ok, cancel: ok, execute: ok,
    });
    const t = fake.client(ALICE);
    const me = ALICE.publicKey();
    const h = new Uint8Array(32).fill(9);

    await send(await t.deposit({ from: me, amount: 50n }));
    const proposed = await send(await t.propose({ member: me, recipient: BOB.publicKey(), amount: 5n, memo_hash: h }));
    await send(await t.propose_config({ member: me, members: [me, BOB.publicKey()], config: CONFIG, memo_hash: h }));
    await send(await t.commit({ member: me, proposal_id: 1n, commitment: h }));
    await send(await t.reveal({ member: me, proposal_id: 1n, approve: true, salt: h }));
    await send(await t.cancel({ member: me, proposal_id: 1n }));
    await send(await t.execute({ proposal_id: 1n }));

    expect(proposed).toEqual({ result: 1n, hash: "hash-2" });
    expect(fake.sent.map(({ fn, args }) => [fn, args])).toEqual([
      ["deposit", [me, 50n]],
      ["propose", [me, BOB.publicKey(), 5n, h]],
      ["propose_config", [me, [me, BOB.publicKey()], CONFIG, h]],
      ["commit", [me, 1n, h]],
      ["reveal", [me, 1n, true, h]],
      ["cancel", [me, 1n]],
      ["execute", [1n]],
    ]);
  });

  it("creates a treasury from the wasm hash, members and settings, and returns its address", async () => {
    const fake = new FakeRpc({ __constructor: ok });
    const members = [ALICE.publicKey(), BOB.publicKey()];
    const { treasury, hash } = await LihimTreasury.create({ members, config: CONFIG }, {
      wasmHash: "ab".repeat(32), networkPassphrase: Networks.TESTNET, rpcUrl: "https://rpc.invalid",
      server: fake as any, publicKey: ALICE.publicKey(), signTransaction: ALICE,
    });
    expect(fake.sent.map(({ fn, args }) => [fn, args])).toEqual([["__constructor", [members, CONFIG, "ab".repeat(32)]]]);
    expect(treasury).toBeInstanceOf(LihimTreasury);
    expect(treasury.options.contractId).toBe(CONTRACT);
    expect(hash).toBe("hash-1");
  });

  it("does not send a call that a contract-account member has not authorized", async () => {
    const fake = new FakeRpc({ cancel: ok });
    fake.authorizer = CONTRACT;
    const t = fake.client(ALICE);
    const cancel = () => t.cancel({ member: CONTRACT, proposal_id: 1n });
    await expect(send(await cancel())).rejects.toThrow(`${CONTRACT} must authorize this call first`);
    expect(fake.sent).toEqual([]);

    const authorize = (tx: any) => tx.signAuthEntries({ address: CONTRACT, authorizeEntry: async (entry: any) => {
      entry.credentials.address.signature = xdr.ScVal.scvBool(true);
      return entry;
    } });
    await send(await cancel(), authorize);
    const { auth } = fake.sent[0]!.tx.operations[0] as any;
    expect(auth[0].credentials.address.signature.type).toBe("scvBool");
  });

  it("has a typed method for every read", async () => {
    const t = new FakeRpc({
      config: () => CONFIG, members: () => [ALICE.publicKey()], balance: () => 7n, proposal: () => PROPOSAL,
      vote: () => ({ tag: "Revealed", values: [false] }), cancel_vote: () => true,
      spending: () => ({ period_start: 0n, period_end: 10n, paid: 4n, remaining: 96n }),
    }).client();
    const key = { proposal_id: 1n, member: ALICE.publicKey() };
    expect(resultOf(await t.config())).toEqual(CONFIG);
    expect(resultOf(await t.members())).toEqual([ALICE.publicKey()]);
    expect(resultOf(await t.balance())).toBe(7n);
    expect(resultOf(await t.proposal({ proposal_id: 1n })).kind).toEqual(PROPOSAL.kind);
    expect(resultOf(await t.vote(key))).toEqual({ tag: "Revealed", values: [false] });
    expect(resultOf(await t.cancel_vote(key))).toBe(true);
    expect(resultOf(await t.spending()).remaining).toBe(96n);
  });

  it("signs with the member's own key", async () => {
    const fake = new FakeRpc({ execute: ok });
    await send(await fake.client(ALICE).execute({ proposal_id: 1n }));
    const { tx } = fake.sent[0]!;
    expect(tx.source).toBe(ALICE.publicKey());
    expect(Keypair.fromPublicKey(ALICE.publicKey()).verify(tx.hash(), tx.signatures[0]!.signature as any)).toBe(true);
  });

  it("turns a refusal into a TreasuryError and sends nothing", async () => {
    const fake = new FakeRpc({ execute: () => refuse(317) });
    const call = send(await fake.client(ALICE).execute({ proposal_id: 1n }));
    await expect(call).rejects.toThrow(TreasuryError);
    await expect(call).rejects.toMatchObject({ code: 317, reason: "InDelay" });
    expect(fake.sent).toEqual([]);
  });

  it("reports a transaction that fails on-chain, with its hash", async () => {
    const fake = new FakeRpc({ execute: ok });
    fake.outcome = "FAILED";
    await expect(send(await fake.client(ALICE).execute({ proposal_id: 1n }))).rejects.toThrow("hash-1 failed on-chain");
  });
});

describe("treasury and proposal status (SOW SDK capability 4)", () => {
  it("reads the treasury's status from contract state", async () => {
    const spending = { period_start: 0n, period_end: 10n, paid: 4n, remaining: 96n };
    const members = [ALICE.publicKey(), BOB.publicKey()];
    const t = new FakeRpc({ config: () => CONFIG, members: () => members, balance: () => 7n, spending: () => spending });
    expect(await t.client().getTreasuryStatus()).toEqual({
      contractId: CONTRACT, config: CONFIG, members, balance: 7n, spending, proposalCount: 2n,
    });
  });

  it("reads a proposal's phase, commit count and deadlines", async () => {
    const voting = await new FakeRpc({ proposal: () => PROPOSAL }).client().getProposalStatus(1n);
    expect(voting).toMatchObject({ phase: "Voting", commits: 1, voting_ends: 1060n });
    expect(voting.executable_from).toBeUndefined();

    const approved = { ...PROPOSAL, approvals: 2, approved_at: 1070n, status: { tag: "Approved" } };
    expect(await new FakeRpc({ proposal: () => approved }).client().getProposalStatus(1n)).toMatchObject({
      phase: "Approved", executable_from: 1100n, expires_at: 1400n,
    });
  });

  it("says so when the proposal does not exist", async () => {
    const t = new FakeRpc({ proposal: () => refuse(308) }).client();
    await expect(t.getProposalStatus(9n)).rejects.toMatchObject({ reason: "ProposalNotFound" });
  });
});

import { chmodSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Networks, hash, nativeToScVal, xdr, type rpc } from "@stellar/stellar-sdk";
import type { AssembledTransaction } from "@stellar/stellar-sdk/contract";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { main } from "../src/cli.js";
import { LihimTreasury, resultOf } from "../src/client.js";
import { formatAmount, formatDuration, parseAmount, parseDuration } from "../src/format.js";
import { FileVoteStore } from "../src/node.js";
import { computeCommitment } from "../src/votes.js";
import { ALICE, BOB, CONFIG, CONTRACT, FakeRpc, PROPOSAL, TOKEN, refuse } from "./fake-rpc.js";

const ok = () => undefined;
const me = ALICE.publicKey();
const members = [me, BOB.publicKey()];
const now = BigInt(Math.floor(Date.now() / 1000));
const VOTING = { ...PROPOSAL, created_at: now, voting_ends: now + 7_230n, reveal_ends: now + 14_430n };
const REVEALING = { ...VOTING, voting_ends: now - 60n, reveal_ends: now + 3_630n, status: { tag: "Revealing" } };
const APPROVED = { ...REVEALING, approvals: 2, approved_at: now, execution_delay: 3_630n, status: { tag: "Approved" } };
const COMMANDS = ["create", "deposit", "propose", "commit", "reveal", "cancel", "execute", "status"];

class CliRpc extends FakeRpc {
  passphrase: string = Networks.TESTNET;
  override closeTime = now;
  events: unknown[] = [];

  constructor(handlers: FakeRpc["handlers"] = {}) {
    super({
      config: () => CONFIG, members: () => members, balance: () => 1_230_000_000n,
      spending: () => ({ period_start: now, period_end: now + 90_030n, paid: 40_000_000n, remaining: 60_000_000n }),
      proposal: () => VOTING, vote: () => null, cancel_vote: () => false, ...handlers,
    });
  }
  async getNetwork() {
    return { passphrase: this.passphrase };
  }
  async getHealth() {
    return { oldestLedger: 100, latestLedger: 121_060 };
  }
  async getEvents() {
    return { events: this.events, cursor: `${121_060n << 32n}-0`, oldestLedger: 100, latestLedger: 121_060 };
  }
}

let dir: string;
beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), "lihim-cli-"))));
afterEach(() => {
  rmSync(dir, { recursive: true });
  vi.restoreAllMocks();
});

async function run(argv: string[], fake = new CliRpc(), env: NodeJS.ProcessEnv = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await main(argv, {
    env: { LIHIM_TREASURY: CONTRACT, LIHIM_SECRET: ALICE.secret(), ...env },
    out: (line) => out.push(line),
    err: (line) => err.push(line),
    server: () => fake as unknown as rpc.Server,
    store: new FileVoteStore(join(dir, "votes")),
  });
  return { code, out: out.join("\n"), err: err.join("\n"), sent: fake.sent.map(({ fn, args }) => [fn, args]) };
}

describe("command line", () => {
  it.each(COMMANDS)("%s --help shows its options and an example, and sends nothing", async (name) => {
    const { code, out, sent } = await run([name, "--help"]);
    expect(code).toBe(0);
    expect(out).toContain(`Usage: lihim-treasury ${name} `);
    expect(out).toMatch(new RegExp(`Example\n  lihim-treasury ${name} --`));
    expect(out).toContain("contract account (C..) cannot sign here");
    expect(sent).toEqual([]);
  });

  it("lists all eight commands in --help", async () => {
    const { out } = await run(["--help"]);
    for (const name of COMMANDS) expect(out).toMatch(new RegExp(`^  ${name} `, "m"));
  });

  it.each([
    [[], "give a command"],
    [["pay"], 'no command "pay"'],
    [["deposit"], "--amount is missing"],
    [["deposit", "--amount", "0"], "more than zero"],
    [["deposit", "--amount", "1", "--what"], "--what"],
    [["propose", "--to", "GABC", "--amount", "1", "--memo", "x"], "--to needs a valid address"],
    [["commit", "--proposal", "1"], "either --approve or --reject"],
    [["commit", "--proposal", "1", "--approve", "--reject"], "either --approve or --reject"],
    [["reveal", "--proposal", "0"], "must be a proposal's number"],
    [["status", "--treasury", me], "must be a contract address"],
    [["status", "--rpc-url", "http://localhost:8000"], "https://"],
  ])("exits 2 on %j", async (argv, message) => {
    const { code, err, sent } = await run(argv);
    expect(code).toBe(2);
    expect(err).toContain(message);
    expect(err).toContain("--help");
    expect(sent).toEqual([]);
  });

  it("refuses a network other than Testnet before it signs", async () => {
    const fake = new CliRpc({ execute: ok });
    fake.passphrase = Networks.PUBLIC;
    const { code, err, sent } = await run(["execute", "--proposal", "1"], fake);
    expect(code).toBe(1);
    expect(err).toContain("Testnet only");
    expect(sent).toEqual([]);
  });
});

describe("amounts and durations", () => {
  it.each([
    ["1", 10_000_000n], ["12.5", 125_000_000n], ["0.0000001", 1n], ["922337203685.4775807", 9_223_372_036_854_775_807n],
  ])("reads and prints %s exactly", (text, amount) => {
    expect(parseAmount(text)).toBe(amount);
    expect(formatAmount(amount)).toBe(text);
  });

  it("prints round amounts without a fraction", () => {
    expect([0n, 100_000_000n, 1_000_000_000n].map(formatAmount)).toEqual(["0", "10", "100"]);
  });

  it.each(["", "0", "0.0", "-1", "+1", "1e3", "0x10", "1.", ".5", "1,000", "1.00000001", " 1", "1\n", "NaN", "9".repeat(40)])(
    "refuses the amount %j", (text) => expect(() => parseAmount(text)).toThrow("--amount"),
  );

  it.each([["1s", 1n], ["90m", 5_400n], ["24h", 86_400n], ["365d", 31_536_000n]])("reads %s", (text, seconds) => {
    expect(parseDuration(text, "--delay")).toBe(seconds);
  });

  it.each(["", "7", "0d", "1.5h", "-1d", "1w", "1d12h", "1 d", "366d"])("refuses the duration %j", (text) =>
    expect(() => parseDuration(text, "--delay")).toThrow("--delay"),
  );

  it("prints a duration exactly, or its largest units", () => {
    expect([0n, 59n, 5_400n, 86_400n, 183_845n].map((s) => formatDuration(s))).toEqual(["0s", "59s", "1h 30m", "1d", "2d 3h 4m 5s"]);
    expect(formatDuration(183_845n, 2)).toBe("2d 3h");
  });
});

describe("signing key", () => {
  const key = BOB.secret();

  it.each([
    [["deposit", "--amount", "1", "--secret", key]],
    [["deposit", "--amount", "1", `--secret=${key}`]],
    [["deposit", "--amount", "1", `--secret-key=${key}`]],
    [["deposit", "--amount", "1", "--identity", key]],
    [["deposit", "--amount", "1", "--identity", key.toLowerCase()]],
    [["deposit", "--amount", "1", key]],
    [["deposit", "--amount", key]],
    [["deposit", "--amount", "1", "--treasury", key]],
    [[key]],
  ])("refuses a key on the command line without repeating it (%#)", async (argv) => {
    const { code, out, err, sent } = await run(argv);
    expect(code).toBe(2);
    expect(`${out}${err}`.toUpperCase()).not.toContain(key);
    expect(sent).toEqual([]);
  });

  it("does not repeat a malformed LIHIM_SECRET", async () => {
    const { code, err } = await run(["deposit", "--amount", "1"], undefined, { LIHIM_SECRET: `${key}x` });
    expect(code).toBe(2);
    expect(err).not.toContain(key);
  });

  it("signs with a Stellar CLI identity, which wins over LIHIM_SECRET", async () => {
    writeFileSync(join(dir, "stellar"), `#!/bin/sh\n[ "$*" = "keys secret bob" ] && echo ${key}\n`);
    chmodSync(join(dir, "stellar"), 0o700);
    const env = { PATH: `${dir}:/bin:/usr/bin` };
    const { code, out, err, sent } = await run(["deposit", "--amount", "1", "--identity", "bob"], new CliRpc({ deposit: ok }), env);
    expect(code).toBe(0);
    expect(sent).toEqual([["deposit", [BOB.publicKey(), 10_000_000n]]]);
    expect(out + err).not.toContain(key);

    const unknown = await run(["deposit", "--amount", "1", "--identity", "carol"], undefined, env);
    expect(unknown).toMatchObject({ code: 1, sent: [] });
    expect(unknown.err).toContain("stellar keys ls");
  });

  it("says so when the Stellar CLI is not installed", async () => {
    const { code, err } = await run(["deposit", "--amount", "1", "--identity", "bob"], undefined, { PATH: dir });
    expect(code).toBe(1);
    expect(err).toContain("not installed");
  });
});

describe("sending commands", () => {
  const link = (n: number) => `Transaction: hash-${n}\n  https://stellar.expert/explorer/testnet/tx/hash-${n}`;

  it.each([
    [["deposit", "--amount", "2.5"], ["deposit", [me, 25_000_000n]], "Deposited 2.5 XLM"],
    [
      ["propose", "--to", BOB.publicKey(), "--amount", "5", "--memo", "Café"],
      ["propose", [me, BOB.publicKey(), 50_000_000n, hash(new TextEncoder().encode("Café"))]],
      "Created proposal 1",
    ],
    [["cancel", "--proposal", "1"], ["cancel", [me, 1n]], "vote to cancel proposal 1"],
    [["execute", "--proposal", "1"], ["execute", [1n]], "Executed proposal 1"],
  ])("%j prints what it did, the hash and the link", async (argv, call, message) => {
    const { code, out, err, sent } = await run(argv, new CliRpc({ deposit: ok, propose: () => 1n, cancel: ok, execute: ok }));
    expect({ code, err }).toEqual({ code: 0, err: "" });
    expect(sent).toEqual([call]);
    expect(out).toContain(message);
    expect(out).toContain(link(1));
  });

  it("propose prints the memo hash and says to share the text", async () => {
    const { out } = await run(["propose", "--to", me, "--amount", "1", "--memo", "rent"], new CliRpc({ propose: () => 1n }));
    expect(out).toContain(hash(new TextEncoder().encode("rent")).reduce((s, b) => s + b.toString(16).padStart(2, "0"), ""));
    expect(out).toContain("Send the members the exact memo text");
    expect(out).toContain("Voting is open until");
  });

  it("create sends the settings and prints the line that selects the new treasury", async () => {
    const create = vi.spyOn(LihimTreasury, "create").mockImplementation(async (_, options) => ({
      treasury: new LihimTreasury({ ...options, contractId: CONTRACT }), hash: "hash-1",
    }));
    const { code, out } = await run([
      "create", "--members", members.join(","), "--threshold", "2", "--cancel-quorum", "1", "--cap", "0.00001",
      "--period", "7d", "--voting", "60s", "--reveal", "1m", "--delay", "30s", "--expiry", "5m",
    ]);
    expect(code).toBe(0);
    expect(create.mock.calls[0]![0]).toEqual({ members, config: { ...CONFIG, token: TOKEN } });
    expect(create.mock.calls[0]![1].wasmHash).toBe("78e40cac01cfb2ed82e7b2b869f9c9310bd35ad4fb817dd8348e6db176ac6094");
    expect(out).toContain(`export LIHIM_TREASURY=${CONTRACT}`);
    expect(out).toContain(link(1));
  });

  it("create refuses a token that is not a Stellar Asset Contract", async () => {
    const fake = Object.assign(new CliRpc(), { getContractInstance: async () => ({ executable: { type: "contractExecutableWasm" } }) });
    const { code, err, sent } = await run([
      "create", "--members", members.join(","), "--threshold", "2", "--cancel-quorum", "1", "--cap", "1",
      "--period", "7d", "--voting", "1m", "--reveal", "1m", "--delay", "1m", "--expiry", "5m", "--token", CONTRACT,
    ], fake);
    expect({ code, sent }).toEqual({ code: 1, sent: [] });
    expect(err).toContain("not a Stellar Asset Contract");
  });

  it("commits a sealed vote, then reveals it from the saved file", async () => {
    let commitment: Uint8Array | undefined;
    const fake = new CliRpc({
      commit: ([, , c]) => void (commitment = c),
      vote: () => (commitment ? { tag: "Committed", values: [commitment] } : null),
      reveal: ok,
    });
    const committed = await run(["commit", "--proposal", "1", "--reject"], fake);
    expect(committed).toMatchObject({ code: 0, err: "" });
    expect(committed.out).toContain(link(1));
    expect(committed.out).toContain(join(dir, "votes", `${CONTRACT}-1-${me}-`));
    expect(committed.out).toContain("keep it until you reveal");
    expect(committed.out).toMatch(/Voting is open until .*\(in 2h.*\)[^]*close .*\(in 4h/);

    const [file] = readdirSync(join(dir, "votes"));
    const { salt } = JSON.parse(readFileSync(join(dir, "votes", file!), "utf8"));
    fake.handlers.proposal = () => REVEALING;
    const revealed = await run(["reveal", "--proposal", "1"], fake);
    expect(revealed).toMatchObject({ code: 0, err: "" });
    expect(revealed.out).toContain("proposal 1: reject");
    expect(revealed.out).toContain(link(2));
    expect(revealed.sent[1]).toEqual(["reveal", [me, 1n, false, Uint8Array.from(Buffer.from(salt, "hex"))]]);
    expect(committed.out + revealed.out).not.toContain(salt);
  });

  it("still reports success when the read after a landed transaction fails", async () => {
    const fake = new CliRpc({ execute: ok, proposal: () => refuse(308) });
    const { code, out, err } = await run(["execute", "--proposal", "1"], fake);
    expect({ code, err }).toEqual({ code: 0, err: "" });
    expect(out).toContain(link(1));
  });
});

describe("failures in plain words", () => {
  const pays = { ...APPROVED, kind: { tag: "Payment", values: [{ recipient: me, amount: 80n }] }, status: { tag: "Executable" } };

  it.each([
    ["execute", 317, APPROVED, /still in its execution delay.*executed from .*\(in 1h/],
    ["execute", 309, VOTING, /cannot be executed.*Voting is open until/],
    ["execute", 320, { ...APPROVED, status: { tag: "Expired" } }, /cannot be executed.*not executed before it expired/],
    ["cancel", 321, REVEALING, /only possible during its execution delay.*must now reveal/],
    ["cancel", 306, APPROVED, new RegExp(`${me} is not a member`)],
    ["cancel", 322, APPROVED, /already voted to cancel/],
    ["execute", 308, VOTING, /no proposal 1 in this treasury/],
    ["execute", 10, pays, /does not hold enough to pay/],
    ["execute", 14, pays, /account does not exist yet/],
  ] as const)("%s refused with %i", async (name, code, proposal, message) => {
    const fake = new CliRpc({ [name]: () => refuse(code), proposal: () => proposal });
    const result = await run([name, "--proposal", "1"], fake);
    expect(result).toMatchObject({ code: 1, sent: [], out: "" });
    expect(result.err).toMatch(message);
    expect(result.err).not.toMatch(/\n\s+at |HostError/);
  });

  it("OverCap says what is left and when to try again", async () => {
    const spending = () => ({ period_start: 0n, period_end: now + 120n, paid: 40n, remaining: 60n });
    const fake = new CliRpc({ execute: () => refuse(318), proposal: () => ({ ...pays, expiry: 9_000n }), spending });
    const { err } = await run(["execute", "--proposal", "1"], fake);
    expect(err).toMatch(/pays 0.000008 XLM, but the spending cap leaves 0.000006 XLM.*Execute it again after/);
  });

  it("RevealNotOpen says when reveals open", async () => {
    const vote = { proposalId: 1n, member: me, approve: true, salt: new Uint8Array(32).fill(5) };
    await new FileVoteStore(join(dir, "votes")).add({ ...vote, contractId: CONTRACT });
    const fake = new CliRpc({ vote: () => ({ tag: "Committed", values: [computeCommitment(vote)] }), reveal: () => refuse(312) });
    const { code, err } = await run(["reveal", "--proposal", "1"], fake);
    expect(code).toBe(1);
    expect(err).toMatch(/cannot be revealed yet.*Voting is open until .*\nReveals open then/);
  });

  it("a proposal that does not exist is not reported as a missing vote", async () => {
    const { err } = await run(["reveal", "--proposal", "9"], new CliRpc({ proposal: () => refuse(308) }));
    expect(err).toContain("no proposal 9");
  });

  it("an unconfirmed transaction may still land", async () => {
    const fake = new CliRpc({ commit: ok });
    fake.getTransaction = async () => {
      throw new Error("socket hang up");
    };
    const { code, err, sent } = await run(["commit", "--proposal", "1", "--approve"], fake);
    expect(code).toBe(1);
    expect(sent).toHaveLength(1);
    expect(err).toContain("may still land");
    expect(err).toContain("Your sealed vote is saved");
    expect(err).toContain(`/tx/${Buffer.from(fake.sent[0]!.tx.hash()).toString("hex")}`);
  });

  it("a transaction the network turns away changed nothing", async () => {
    const fake = new CliRpc({ execute: ok });
    fake.sendTransaction = async () => ({ status: "TRY_AGAIN_LATER", hash: "x", latestLedger: 1, latestLedgerCloseTime: 0 });
    const { err } = await run(["execute", "--proposal", "1"], fake);
    expect(err).toContain("nothing changed. Try again");
  });

  it("says why the network turned a transaction away", async () => {
    const fake = new CliRpc({ execute: ok });
    fake.sendTransaction = async () =>
      ({ status: "ERROR", hash: "x", latestLedger: 1, latestLedgerCloseTime: 0, errorResult: { result: "tx_insufficient_balance" } }) as any;
    expect((await run(["execute", "--proposal", "1"], fake)).err).toContain("(tx_insufficient_balance)");
  });

  it("a duplicate of a transaction already sent may still land", async () => {
    const fake = new CliRpc({ execute: ok });
    fake.sendTransaction = async () => ({ status: "DUPLICATE", hash: "x", latestLedger: 1, latestLedgerCloseTime: 0 });
    expect((await run(["execute", "--proposal", "1"], fake)).err).toContain("may still land");
  });

  it.each([
    ["more than the whole cap", { amount: 101n }, 9_000n, /more than the whole cap/],
    ["expiring before the next period", { amount: 80n }, 10n, /expires before the next period/],
  ])("OverCap for a payment %s", async (_, payment, expiry, message) => {
    const spending = () => ({ period_start: 0n, period_end: now + 90_000n, paid: 40n, remaining: 60n });
    const proposal = () => ({ ...pays, kind: { tag: "Payment", values: [{ recipient: me, ...payment }] }, expiry });
    const { err } = await run(["execute", "--proposal", "1"], new CliRpc({ execute: () => refuse(318), proposal, spending }));
    expect(err).toMatch(message);
  });

  it("a transaction that fails on-chain is an error, with its link", async () => {
    const fake = new CliRpc({ execute: ok });
    fake.outcome = "FAILED";
    const { code, err } = await run(["execute", "--proposal", "1"], fake);
    expect(code).toBe(1);
    expect(err).toMatch(/failed on-chain[^]*\/tx\/[0-9a-f]{64}/);
  });

  it("names the setting the constructor refused, which the RPC reports only in its events", () => {
    const code = xdr.ScVal.scvError(xdr.ScError.sceContract(301));
    const topics = [nativeToScVal("error", { type: "symbol" }), code];
    const tx = {
      options: { method: "__constructor" },
      simulation: {
        id: "1", latestLedger: 1, _parsed: true, error: "HostError: Error(Context, InvalidAction)",
        events: [{ event: { body: { value: { topics } } } }],
      },
    } as unknown as AssembledTransaction<unknown>;
    expect(() => resultOf(tx)).toThrow("DuplicateMember");
  });
});

describe("status", () => {
  const event = (topics: unknown[], data: unknown) => ({
    id: "1-1", ledger: 121_000, ledgerClosedAt: new Date(Number(now - 3_600n) * 1000).toISOString(), txHash: "ab".repeat(32),
    topic: topics.map((t) => nativeToScVal(t, { type: typeof t === "bigint" ? "u64" : "symbol" })), value: nativeToScVal(data),
  });

  it("shows the treasury, its open proposals and its history, and signs nothing", async () => {
    const fake = new CliRpc({
      proposal: ([id]) => (id === 2n ? { ...VOTING, id } : { ...PROPOSAL, id, status: { tag: "Rejected" } }),
    });
    fake.events = [event(["approved", 2n], [2])];
    const { code, out, err, sent } = await run(["status"], fake, { LIHIM_SECRET: undefined });
    expect({ code, err, sent }).toEqual({ code: 0, err: "", sent: [] });
    expect(out).toContain(`https://stellar.expert/explorer/testnet/contract/${CONTRACT}`);
    expect(out).toMatch(/Balance: +123 XLM/);
    expect(out).toMatch(/Approvals needed: +2 of 2 members/);
    expect(out).toContain("4 XLM paid, 6 XLM left");
    expect(out).toMatch(/Period ends: .*\(in 1d 1h\)/);
    for (const member of members) expect(out).toContain(member);
    expect(out).toContain(`#2  Voting: pay 0.0000005 XLM to ${BOB.publicKey()}`);
    expect(out).toContain("1 of 2 members committed. Voting is open until");
    expect(out).not.toContain("#1 ");
    expect(out).toContain(`#2: approved with 2 approvals\n      ${"ab".repeat(32)}`);
    expect(out).toContain("The RPC keeps events for about 7d only");
    expect(out).not.toContain("Only the newest");
  });

  it("lists an executable proposal as open, and the newest events", async () => {
    const proposal = () => ({ ...APPROVED, approved_at: now - 3_700n, status: { tag: "Executable" } });
    const fake = new CliRpc({ proposal });
    fake.events = Array.from({ length: 12 }, (_, i) => ({ ...event(["approved", BigInt(i + 1)], [2]), id: `${i}-1` }));
    const { out } = await run(["status"], fake);
    expect(out).toContain("Executable: pay");
    expect(out).toContain("#12: approved");
    expect(out).not.toContain("#2: approved");
    expect(out).toContain("last 10 of 12 events");
  });

  it("shows what an open proposal would change in the settings", async () => {
    const change = { members: [me, CONTRACT], config: { ...CONFIG, threshold: 1 } };
    const proposal = () => ({ ...VOTING, kind: { tag: "ConfigChange", values: [change] } });
    const fake = new CliRpc({ proposal });
    fake.nextProposalId = 2n;
    const list = await run(["status"], fake);
    const full = await run(["status", "--proposal", "1"], fake);
    for (const { out } of [list, full]) {
      expect(out).toMatch(/Approvals needed: +1 of 2 members \(now 2 of 2 members\)/);
      expect(out).toContain(`${CONTRACT} (added)`);
      expect(out).toContain(`${BOB.publicKey()} (removed)`);
    }
    expect(full.out).toContain("Settings it would put in force");
  });

  it("shows each member's vote and cancel vote on one proposal", async () => {
    const votes = { [me]: { tag: "Revealed", values: [false] }, [BOB.publicKey()]: { tag: "Committed", values: [new Uint8Array(32)] } };
    const fake = new CliRpc({ proposal: () => ({ ...APPROVED, commits: 3 }), vote: ([, m]) => votes[m], cancel_vote: ([, m]) => m === me });
    const { out } = await run(["status", "--proposal", "1"], fake);
    expect(out).toMatch(/Status: +Approved/);
    expect(out).toContain(`${me}  rejected, voted to cancel`);
    expect(out).toContain(`${BOB.publicKey()}  sealed`);
    expect(out).toContain("1 more from members who have since left");
  });

  it("counts cancel votes against the members left, when they are fewer than the quorum", async () => {
    const fake = new CliRpc({ proposal: () => ({ ...APPROVED, cancel_quorum: 5 }) });
    expect((await run(["status", "--proposal", "1"], fake)).out).toMatch(/Cancel votes: +0 of 2 needed/);
  });

  it("says so when older proposals were not checked", async () => {
    const fake = new CliRpc({ proposal: ([id]) => ({ ...PROPOSAL, id, status: { tag: "Executed" } }) });
    fake.nextProposalId = 31n;
    expect((await run(["status"], fake)).out).toContain("Only the newest 20 of 30 proposals were checked");
  });

  it("keeps the status when the history cannot be read", async () => {
    const fake = new CliRpc();
    fake.getHealth = async () => {
      throw new Error("events are off");
    };
    const { code, out } = await run(["status"], fake);
    expect(code).toBe(0);
    expect(out).toContain("123 XLM");
    expect(out).toContain("could not be read: events are off");
  });
});

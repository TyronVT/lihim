// Week 3 Testnet check for LihimTreasury spending safeguards (LIH-13,
// LIH-14, LIH-15, LIH-16). Not run by CI; run by hand. Takes about ten
// minutes, most of it waiting for windows, delays and the spend period.
//
//   npm ci                                         # repo root, once
//   (cd contracts/lihim-treasury && stellar contract build)
//   node contracts/lihim-treasury/scripts/week3-check.mjs
//
// Uses fresh friendbot-funded keys and test XLM only. A 2-of-3 treasury with
// a cancel quorum of 2, a 6 XLM cap per 7-minute period, a 1-minute delay and
// a 5-minute expiry runs five proposals, all approved by sealed votes:
//   1. 5 XLM: refused during the delay, one cancel vote (below the quorum),
//      then executed by a non-member once the delay ends.
//   2. 3 XLM: refused for the cap (5 + 3 > 6), executed in the next period.
//   3. 1 XLM: two cancel votes reach the quorum and cancel it.
//   4. A config change: add a fourth member and raise M to 3, executed.
//   5. 1 XLM: left alone until it expires.
// Every refusal case is checked in simulation against the live contract.
// Prints a Stellar Expert link for every transaction. Results are written
// up in ../WEEK3-CHECK.md.

import { readFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import {
  Address,
  Asset,
  BASE_FEE,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
} from "@stellar/stellar-sdk";

const PASSPHRASE = Networks.TESTNET;
const server = new rpc.Server(process.env.RPC_URL ?? "https://soroban-testnet.stellar.org");
const HERE = new URL("../", import.meta.url);
const XLM = 10_000_000n; // stroops per XLM
const SAC = Asset.native().contractId(PASSPHRASE);

const expert = (h) => `https://stellar.expert/explorer/testnet/tx/${h}`;
const addr = (a) => new Address(a).toScVal();
const i128 = (n) => nativeToScVal(n, { type: "i128" });
const u64 = (n) => nativeToScVal(n, { type: "u64" });
const bytes = (b) => nativeToScVal(b, { type: "bytes" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The sealed-vote commitment. Layout: README.md, "Commitment". */
function commitment(proposalId, member, approve, salt) {
  const id = Buffer.alloc(8);
  id.writeBigUInt64BE(BigInt(proposalId));
  return createHash("sha256")
    .update(Buffer.concat([id, addr(member).toXDR(), Buffer.from([approve ? 1 : 0]), salt]))
    .digest();
}

function check(cond, what) {
  if (!cond) throw new Error(`FAIL  ${what}`);
  console.log(`PASS  ${what}`);
}

// Self-check: this script's commitment() must reproduce the published vectors.
const { vectors } = JSON.parse(readFileSync(new URL("test-vectors/commitment.json", HERE)));
check(
  vectors.every((v) =>
    commitment(v.proposal_id, v.member, v.approve, Buffer.from(v.salt, "hex")).toString("hex") === v.commitment),
  `commitment() reproduces all ${vectors.length} test vectors`,
);

async function build(source, op) {
  const account = await server.getAccount(source.publicKey());
  return new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(op)
    .setTimeout(120)
    .build();
}

const txs = [];
/** `source` pays the fee and signs, so it is also the `require_auth` signer. */
async function submit(label, source, op) {
  const tx = await server.prepareTransaction(await build(source, op));
  tx.sign(source);
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") {
    throw new Error(`${label}: rejected (${sent.errorResult?.toXDR("base64")})`);
  }
  const res = await server.pollTransaction(sent.hash, { attempts: 40 });
  if (res.status !== "SUCCESS") throw new Error(`${label}: ${res.status} ${sent.hash}`);
  console.log(`PASS  ${label}\n      ${sent.hash}\n      ${expert(sent.hash)}`);
  txs.push({ label, hash: sent.hash });
  return res.returnValue;
}

const call = (label, source, contract, fn, args) =>
  submit(label, source, Operation.invokeContractFunction({ contract, function: fn, args }));

async function simulate(source, contract, fn, args) {
  return server.simulateTransaction(
    await build(source, Operation.invokeContractFunction({ contract, function: fn, args })),
  );
}

async function read(contract, fn, args = []) {
  const sim = await simulate(members[0], contract, fn, args);
  if (!rpc.Api.isSimulationSuccess(sim)) throw new Error(`${fn}: ${sim.error}`);
  return scValToNative(sim.result.retval);
}

/** The call must be refused in simulation with this contract error code. */
async function refused(what, code, source, fn, args) {
  const sim = await simulate(source, treasury, fn, args);
  const error = rpc.Api.isSimulationSuccess(sim) ? "accepted" : sim.error;
  check(error.includes(`Error(Contract, #${code})`), `refused: ${what} (Error(Contract, #${code}))`);
}

const members = [Keypair.random(), Keypair.random(), Keypair.random()];
const [A, B, C] = members;
const D = Keypair.random(); // joins through the config change; never signs
const outsider = Keypair.random(); // non-member: the payee, and the one who executes
const pk = (k) => k.publicKey();

console.log(`members:  ${members.map(pk).join("\n          ")}`);
console.log(`D (joins later): ${pk(D)}`);
console.log(`outsider: ${pk(outsider)}\nXLM SAC:  ${SAC}\n`);
await Promise.all([...members, outsider].map((k) => server.requestAirdrop(pk(k))));

const CAP = 6n * XLM;
const PERIOD = 420n;
const config = {
  token: SAC,
  threshold: 2,
  cancel_quorum: 2,
  spend_cap: CAP,
  spend_period: PERIOD,
  voting_window: 120n,
  reveal_window: 120n,
  execution_delay: 60n,
  expiry: 300n,
};
const configVal = (c) =>
  nativeToScVal(
    { ...c, token: new Address(c.token) },
    {
      type: {
        token: ["symbol", "address"],
        threshold: ["symbol", "u32"],
        cancel_quorum: ["symbol", "u32"],
        spend_cap: ["symbol", "i128"],
        spend_period: ["symbol", "u64"],
        voting_window: ["symbol", "u64"],
        reveal_window: ["symbol", "u64"],
        execution_delay: ["symbol", "u64"],
        expiry: ["symbol", "u64"],
      },
    },
  );
const memberList = (keys) => nativeToScVal(keys.map((k) => new Address(pk(k))));

const wasm = readFileSync(new URL("target/wasm32v1-none/release/lihim_treasury.wasm", HERE));
console.log(`local wasm sha256 ${createHash("sha256").update(wasm).digest("hex")}`);
const wasmHash = scValToNative(await submit("upload lihim_treasury.wasm", A, Operation.uploadContractWasm({ wasm })));
const treasury = scValToNative(
  await submit("deploy LihimTreasury, 2 of 3, cancel quorum 2, cap 6 XLM per 7 minutes", A,
    Operation.createCustomContract({
      address: new Address(pk(A)),
      wasmHash,
      salt: randomBytes(32),
      constructorArgs: [memberList(members), configVal(config)],
    })),
);
console.log(`      contract ${treasury}`);

const proposal = (id) => read(treasury, "proposal", [u64(id)]);
const status = async (id) => (await proposal(id)).status[0];
const spending = () => read(treasury, "spending");
async function waitWhile(id, current) {
  process.stdout.write(`      waiting for proposal ${id} to leave ${current}`);
  while ((await status(id)) === current) {
    process.stdout.write(".");
    await sleep(5_000);
  }
  console.log();
}

// Each member keeps their own salts; nothing here goes on-chain until reveal.
const salts = new Map();
async function commit(id, member, name) {
  const salt = randomBytes(32);
  salts.set(`${id}:${pk(member)}`, salt);
  await call(`${name} commits a sealed vote on proposal ${id}`, member, treasury, "commit",
    [addr(pk(member)), u64(id), bytes(commitment(id, pk(member), true, salt))]);
}
const reveal = (id, member, name) =>
  call(`${name} reveals approve on proposal ${id}`, member, treasury, "reveal",
    [addr(pk(member)), u64(id), nativeToScVal(true), bytes(salts.get(`${id}:${pk(member)}`))]);
const cancel = (id, member, name) =>
  call(`${name} votes to cancel proposal ${id}`, member, treasury, "cancel", [addr(pk(member)), u64(id)]);
const cancelArgs = (id, member) => [addr(pk(member)), u64(id)];
const execute = (id, what) => call(`outsider (non-member) executes proposal ${id}${what}`, outsider, treasury,
  "execute", [u64(id)]);

await call("member A deposits 20 XLM", A, treasury, "deposit", [addr(pk(A)), i128(20n * XLM)]);
let s = await spending();
const firstPeriodEnd = s.period_end;
check(s.paid === 0n && s.remaining === CAP && s.period_end - s.period_start === PERIOD,
  "spending(): 0 paid, 6 XLM remaining in a 7-minute period");

const pay = async (xlm, n) => scValToNative(
  await call(`member A proposes ${xlm} XLM to the outsider (proposal ${n})`, A, treasury, "propose",
    [addr(pk(A)), addr(pk(outsider)), i128(BigInt(xlm) * XLM), bytes(randomBytes(32))]));
const p1 = await pay(5, 1);
const p2 = await pay(3, 2);
const p3 = await pay(1, 3);
const newConfig = { ...config, threshold: 3 };
const p4 = scValToNative(
  await call("member A proposes a config change: add D, M 2 -> 3 (proposal 4)", A, treasury, "propose_config",
    [addr(pk(A)), memberList([A, B, C, D]), configVal(newConfig), bytes(randomBytes(32))]));
const p5 = await pay(1, 5);
const all = [p1, p2, p3, p4, p5];
await refused("config change with M above the new N", 302, A, "propose_config",
  [addr(pk(A)), memberList([A, B]), configVal(newConfig), bytes(randomBytes(32))]);
await refused("config change that swaps the token", 323, A, "propose_config",
  [addr(pk(A)), memberList(members), configVal({ ...config, token: treasury }), bytes(randomBytes(32))]);

console.log("\nSealed votes: A and B approve all five");
const inTurn = async (member, name) => { for (const id of all) await commit(id, member, name); };
await Promise.all([inTurn(A, "A"), inTurn(B, "B")]);
await refused("cancel vote while voting is open", 321, C, "cancel", cancelArgs(p1, C));
await waitWhile(p5, "Voting");
const revealAll = async (member, name) => { for (const id of all) await reveal(id, member, name); };
await revealAll(A, "A");
await revealAll(B, "B");
check((await Promise.all(all.map(status))).every((st) => st === "Approved"),
  "all five proposals are Approved and in their execution delay");

console.log("\nExecution delay and cancel vote");
await refused("execute during the delay (SOW refusal 8)", 317, outsider, "execute", [u64(p1)]);
await cancel(p1, C, "C");
await refused("second cancel vote by the same member", 322, C, "cancel", cancelArgs(p1, C));
await refused("cancel vote by a non-member", 306, outsider, "cancel", cancelArgs(p1, outsider));
check((await status(p1)) === "Approved", "one cancel vote of the two needed: proposal 1 is still Approved");
await cancel(p3, B, "B");
await cancel(p3, C, "C");
let p = await proposal(p3);
check(p.status[0] === "Cancelled" && p.cancels === 2, "second cancel vote reaches the quorum: proposal 3 is Cancelled");
await refused("execute a cancelled proposal (SOW refusal 10)", 319, outsider, "execute", [u64(p3)]);

await waitWhile(p1, "Approved");
check((await status(p1)) === "Executable", "delay over: proposal 1 is Executable");
await refused("cancel vote after the delay", 321, B, "cancel", cancelArgs(p1, B));
await execute(p1, ": 5 XLM, despite one cancel vote");
check((await read(treasury, "balance")) === 15n * XLM, "treasury balance fell from 20 XLM to 15 XLM");
s = await spending();
check(s.paid === 5n * XLM && s.remaining === 1n * XLM, "spending(): 5 XLM paid, 1 XLM remaining this period");

console.log("\nSpending cap");
await waitWhile(p2, "Approved");
await refused("execute 3 XLM with 1 XLM left under the cap (SOW refusal 9)", 318, outsider, "execute", [u64(p2)]);
check((await status(p2)) === "Executable", "proposal 2 stays Executable after the refusal");
process.stdout.write("      waiting for the next spend period");
while ((await spending()).period_start < firstPeriodEnd) {
  process.stdout.write(".");
  await sleep(5_000);
}
console.log();
s = await spending();
check(s.paid === 0n && s.remaining === CAP, "new period: spending() is back to 0 paid, 6 XLM remaining");
await execute(p2, ": 3 XLM in the new period");
s = await spending();
check(s.paid === 3n * XLM && (await read(treasury, "balance")) === 12n * XLM,
  "spending(): 3 XLM paid in the new period; treasury holds 12 XLM");

console.log("\nConfiguration change");
check((await status(p4)) === "Executable", "proposal 4 (config change) is Executable");
await execute(p4, ": config change");
const cfg = await read(treasury, "config");
const now = await read(treasury, "members");
check(cfg.threshold === 3 && now.length === 4 && now[3] === pk(D),
  "config() shows M = 3 and members() lists 4 members, D included");
const setter = await simulate(A, treasury, "set_config", [configVal(config)]);
check(!rpc.Api.isSimulationSuccess(setter),
  "no setter: calling set_config fails, the function does not exist (SOW refusal 12)");

console.log("\nExpiry");
await waitWhile(p5, "Executable");
check((await status(p5)) === "Expired", "proposal 5 was never executed and is now Expired, with no transaction");
await refused("execute an expired proposal (SOW refusal 11)", 320, outsider, "execute", [u64(p5)]);
check((await read(treasury, "balance")) === 12n * XLM, "treasury still holds 12 XLM");

console.log(`\ntreasury ${treasury}\nwasm     ${Buffer.from(wasmHash).toString("hex")}`);
console.log(JSON.stringify({ treasury, members: members.map(pk), D: pk(D), outsider: pk(outsider), txs }, null, 1));
console.log("All checks passed.");

// Week 2 Testnet check for LihimTreasury sealed approvals (LIH-10, LIH-11,
// LIH-12). Not run by CI; run by hand. Takes about four minutes.
//
//   npm ci                                         # repo root, once
//   (cd contracts/lihim-treasury && stellar contract build)
//   node contracts/lihim-treasury/scripts/week2-check.mjs
//
// Uses fresh friendbot-funded keys and test XLM only. A 2-of-3 treasury with
// 90-second voting and reveal windows runs two proposals on Testnet:
//   1. Three members commit sealed votes (two approve, one rejects), reveal
//      after the window closes, the second approval approves the proposal,
//      and a non-member executes the payment.
//   2. Two members commit an approval but only one reveals. The other is an
//      abstention, so the proposal is rejected at the reveal deadline.
// Every refusal case is checked in simulation against the live contract.
// Prints a Stellar Expert link for every transaction. Results are written
// up in ../WEEK2-CHECK.md.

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
const WINDOW = 90n; // seconds, for both the voting and the reveal window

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
const outsider = Keypair.random(); // non-member: the payee, and the one who executes
const pk = (k) => k.publicKey();

console.log(`members:  ${members.map(pk).join("\n          ")}`);
console.log(`outsider: ${pk(outsider)}\nXLM SAC:  ${SAC}\n`);
await Promise.all([...members, outsider].map((k) => server.requestAirdrop(pk(k))));

const wasm = readFileSync(new URL("target/wasm32v1-none/release/lihim_treasury.wasm", HERE));
console.log(`local wasm sha256 ${createHash("sha256").update(wasm).digest("hex")}`);
const wasmHash = scValToNative(await submit("upload lihim_treasury.wasm", A, Operation.uploadContractWasm({ wasm })));
const treasury = scValToNative(
  await submit("deploy LihimTreasury, 2 of 3", A, Operation.createCustomContract({
    address: new Address(pk(A)),
    wasmHash,
    salt: randomBytes(32),
    constructorArgs: [
      nativeToScVal(members.map((k) => new Address(pk(k)))),
      nativeToScVal(
        {
          token: new Address(SAC),
          threshold: 2,
          cancel_quorum: 2,
          spend_cap: 100n * XLM,
          spend_period: 7n * 86_400n,
          voting_window: WINDOW,
          reveal_window: WINDOW,
          execution_delay: 600n,
          expiry: 86_400n,
        },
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
      ),
    ],
  })),
);
console.log(`      contract ${treasury}`);

const proposal = (id) => read(treasury, "proposal", [u64(id)]);
const status = async (id) => (await proposal(id)).status[0];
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
async function commit(id, member, approve, name) {
  const salt = randomBytes(32);
  salts.set(`${id}:${pk(member)}`, salt);
  await call(`${name} commits a sealed vote on proposal ${id}`, member, treasury, "commit",
    [addr(pk(member)), u64(id), bytes(commitment(id, pk(member), approve, salt))]);
}
const revealArgs = (id, member, approve) =>
  [addr(pk(member)), u64(id), nativeToScVal(approve), bytes(salts.get(`${id}:${pk(member)}`))];
const reveal = (id, member, approve, name) =>
  call(`${name} reveals ${approve ? "approve" : "reject"} on proposal ${id}`, member, treasury, "reveal",
    revealArgs(id, member, approve));

await call("member A deposits 10 XLM", A, treasury, "deposit", [addr(pk(A)), i128(10n * XLM)]);
const propose = async (what) => scValToNative(
  await call(`member A proposes ${what}`, A, treasury, "propose",
    [addr(pk(A)), addr(pk(outsider)), i128(5n * XLM), bytes(randomBytes(32))]));
const p1 = await propose("5 XLM to the outsider (proposal 1)");
const p2 = await propose("another 5 XLM (proposal 2)");

console.log("\nCommit phase");
await Promise.all([commit(p1, A, true, "A"), commit(p1, B, true, "B"), commit(p1, C, false, "C")]);
await Promise.all([commit(p2, A, true, "A"), commit(p2, B, true, "B")]);
let p = await proposal(p1);
check(p.commits === 3 && p.approvals === 0 && p.rejections === 0 && p.status[0] === "Voting",
  "proposal 1 shows 3 commitments, 0 approvals, 0 rejections while voting is open");
const sealed = await Promise.all(members.map((m) => read(treasury, "vote", [u64(p1), addr(pk(m))])));
check(sealed.every((v) => v[0] === "Committed" && v[1].length === 32),
  "vote() shows a 32-byte commitment for each member, approve and reject alike");
await refused("non-member commit", 306, outsider, "commit",
  [addr(pk(outsider)), u64(p1), bytes(commitment(p1, pk(outsider), true, randomBytes(32)))]);
await refused("double commit", 310, A, "commit",
  [addr(pk(A)), u64(p1), bytes(commitment(p1, pk(A), false, randomBytes(32)))]);
await refused("reveal before the window closes", 312, A, "reveal", revealArgs(p1, A, true));

console.log("\nReveal phase");
await waitWhile(p2, "Voting");
await refused("commit after the window", 311, C, "commit",
  [addr(pk(C)), u64(p2), bytes(commitment(p2, pk(C), true, randomBytes(32)))]);
await refused("reveal with the wrong choice", 316, A, "reveal", revealArgs(p1, A, false));
await refused("reveal with the wrong salt", 316, A, "reveal",
  [addr(pk(A)), u64(p1), nativeToScVal(true), bytes(randomBytes(32))]);
await refused("reveal without a commitment", 314, C, "reveal",
  [addr(pk(C)), u64(p2), nativeToScVal(true), bytes(randomBytes(32))]);

await reveal(p1, A, true, "A");
check((await status(p1)) === "Revealing", "one revealed approval of two needed: proposal 1 is still Revealing");
await refused("execute below the threshold", 309, outsider, "execute", [u64(p1)]);
await reveal(p1, B, true, "B");
check((await status(p1)) === "Approved", "second revealed approval: proposal 1 is Approved");
await refused("second reveal by the same member", 315, B, "reveal", revealArgs(p1, B, true));

const before = await read(SAC, "balance", [addr(pk(outsider))]);
await call("outsider (non-member) executes proposal 1", outsider, treasury, "execute", [u64(p1)]);
// The outsider paid the fee for execute, so compare the treasury side exactly.
check((await read(treasury, "balance")) === 5n * XLM, "treasury balance fell from 10 XLM to 5 XLM");
check((await read(SAC, "balance", [addr(pk(outsider))])) > before, "outsider received the payment");
await reveal(p1, C, false, "C");
p = await proposal(p1);
check(p.status[0] === "Executed" && p.approvals === 2 && p.rejections === 1,
  "C's late reject is recorded (2 approvals, 1 rejection) and the outcome stays Executed");

console.log("\nAbstention: proposal 2");
await reveal(p2, A, true, "A");
await refused("execute with one revealed approval of two", 309, outsider, "execute", [u64(p2)]);
await waitWhile(p2, "Revealing");
p = await proposal(p2);
check(p.status[0] === "Rejected" && p.commits === 2 && p.approvals === 1,
  "after the reveal deadline proposal 2 is Rejected: 2 commitments, 1 revealed approval, 1 abstention");
await refused("reveal after the deadline", 313, B, "reveal", revealArgs(p2, B, true));
await refused("execute a rejected proposal", 309, outsider, "execute", [u64(p2)]);
check((await read(treasury, "balance")) === 5n * XLM, "treasury still holds 5 XLM");

console.log(`\ntreasury ${treasury}\nwasm     ${Buffer.from(wasmHash).toString("hex")}`);
console.log(JSON.stringify({ treasury, members: members.map(pk), outsider: pk(outsider), txs }, null, 1));
console.log("All checks passed.");

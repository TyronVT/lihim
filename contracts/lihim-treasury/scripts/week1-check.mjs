// Week 1 Testnet check for LihimTreasury (LIH-5). Not run by CI; run by hand.
//
//   npm ci                                         # repo root, once
//   (cd contracts/lihim-treasury && stellar contract build \
//       && stellar contract build --package treasury-test-wallet)
//   node contracts/lihim-treasury/scripts/week1-check.mjs
//
// Uses fresh friendbot-funded keys and test XLM only. Proves on Testnet:
//   1. A contract holds the native XLM Stellar Asset Contract token and
//      transfers it out: the treasury receives deposits, and a contract
//      account (the test wallet) moves its own XLM out.
//   2. A contract-account member (C address) authorizes treasury calls
//      through `require_auth` and its own `__check_auth`, and a signature
//      from the wrong key is refused.
// Prints a Stellar Expert link for every transaction. Results are written
// up in ../WEEK1-CHECK.md.

import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import {
  Address,
  Asset,
  BASE_FEE,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  authorizeEntry,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";

const PASSPHRASE = Networks.TESTNET;
const server = new rpc.Server(process.env.RPC_URL ?? "https://soroban-testnet.stellar.org");
const RELEASE = new URL("../target/wasm32v1-none/release/", import.meta.url);
const XLM = 10_000_000n; // stroops per XLM
const SAC = Asset.native().contractId(PASSPHRASE);

const payer = Keypair.random(); // pays fees; also the G-account member
const walletKey = Keypair.random(); // the test wallet's ed25519 owner key

const expert = (h) => `https://stellar.expert/explorer/testnet/tx/${h}`;
const addr = (a) => new Address(a).toScVal();
const i128 = (n) => nativeToScVal(n, { type: "i128" });

async function build(op) {
  const account = await server.getAccount(payer.publicKey());
  return new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(op)
    .setTimeout(120)
    .build();
}

async function submit(label, op) {
  const tx = await server.prepareTransaction(await build(op));
  tx.sign(payer);
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") {
    throw new Error(`${label}: rejected (${sent.errorResult?.toXDR("base64")})`);
  }
  const res = await server.pollTransaction(sent.hash, { attempts: 40 });
  if (res.status !== "SUCCESS") throw new Error(`${label}: ${res.status} ${sent.hash}`);
  console.log(`PASS  ${label}\n      ${sent.hash}\n      ${expert(sent.hash)}`);
  return res.returnValue;
}

async function read(contract, fn, args = []) {
  const sim = await server.simulateTransaction(
    await build(Operation.invokeContractFunction({ contract, function: fn, args })),
  );
  if (!rpc.Api.isSimulationSuccess(sim)) throw new Error(`${fn}: ${sim.error}`);
  return scValToNative(sim.result.retval);
}

/** The signature format TestWallet.__check_auth expects: [{public_key, signature}]. */
const walletSigner = (key) => async (_preimage, payload) => ({
  signatureScVal: xdr.ScVal.scvVec([
    nativeToScVal(
      { public_key: key.rawPublicKey(), signature: key.sign(Buffer.from(payload)) },
      { type: { public_key: ["symbol", "bytes"], signature: ["symbol", "bytes"] } },
    ),
  ]),
});

/** Invoke with the test wallet's authorization, signed by `key`. */
async function invokeAsWallet(label, contract, fn, args, key = walletKey) {
  const draft = await build(Operation.invokeContractFunction({ contract, function: fn, args }));
  const sim = await server.simulateTransaction(draft); // records the auth tree
  if (!rpc.Api.isSimulationSuccess(sim)) throw new Error(`${label}: ${sim.error}`);
  const { sequence } = await server.getLatestLedger();
  const auth = await Promise.all(
    sim.result.auth.map((e) => authorizeEntry(e, walletSigner(key), sequence + 100, PASSPHRASE)),
  );
  // prepareTransaction re-simulates with the signed entries, so the fee
  // covers the wallet's __check_auth.
  return submit(label, Operation.invokeContractFunction({ contract, function: fn, args, auth }));
}

async function deploy(name, constructorArgs) {
  const wasmHash = scValToNative(
    await submit(`upload ${name}.wasm`, Operation.uploadContractWasm({
      wasm: readFileSync(new URL(`${name}.wasm`, RELEASE)),
    })),
  );
  const id = scValToNative(
    await submit(`deploy ${name}`, Operation.createCustomContract({
      address: new Address(payer.publicKey()),
      wasmHash,
      constructorArgs,
      salt: randomBytes(32),
    })),
  );
  console.log(`      contract ${id}`);
  return id;
}

function check(cond, what) {
  if (!cond) throw new Error(`FAIL  ${what}`);
  console.log(`PASS  ${what}`);
}

console.log(`fee payer / G member: ${payer.publicKey()}`);
console.log(`wallet owner key:     ${walletKey.publicKey()}`);
console.log(`native XLM SAC:       ${SAC}\n`);
await server.requestAirdrop(payer.publicKey());

// Contract account (smart wallet) with one ed25519 owner key.
const wallet = await deploy("treasury_test_wallet", [
  nativeToScVal(walletKey.rawPublicKey(), { type: "bytes" }),
]);
await submit("fund wallet: 50 XLM from G account", Operation.invokeContractFunction({
  contract: SAC, function: "transfer", args: [addr(payer.publicKey()), addr(wallet), i128(50n * XLM)],
}));

// Treasury with a G member and the C-address wallet as members.
const treasury = await deploy("lihim_treasury", [
  nativeToScVal([new Address(payer.publicKey()), new Address(wallet)]),
  nativeToScVal(
    {
      token: new Address(SAC),
      threshold: 2,
      cancel_quorum: 1,
      spend_cap: 100n * XLM,
      spend_period: 7n * 86_400n,
      voting_window: 600n,
      reveal_window: 600n,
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
]);

console.log("\nCheck 1: SAC custody and transfer out");
await submit("G account deposits 1 XLM into treasury", Operation.invokeContractFunction({
  contract: treasury, function: "deposit", args: [addr(payer.publicKey()), i128(1n * XLM)],
}));
await invokeAsWallet("wallet deposits 20 XLM into treasury (deposit -> SAC transfer, one wallet auth)",
  treasury, "deposit", [addr(wallet), i128(20n * XLM)]);
const held = await read(treasury, "balance");
check(held === 21n * XLM && (await read(SAC, "balance", [addr(treasury)])) === held,
  `treasury holds ${held} stroops (21 XLM) per treasury.balance and SAC.balance`);
await invokeAsWallet("wallet contract transfers 10 XLM out to the G account",
  SAC, "transfer", [addr(wallet), addr(payer.publicKey()), i128(10n * XLM)]);
const left = await read(SAC, "balance", [addr(wallet)]);
check(left === 20n * XLM, `wallet balance after transfer out is ${left} stroops (50 - 20 - 10 = 20 XLM)`);

console.log("\nCheck 2: contract-account member authorizes through require_auth");
const id = scValToNative(await invokeAsWallet("wallet member proposes a 5 XLM payment",
  treasury, "propose", [addr(wallet), addr(payer.publicKey()), i128(5n * XLM),
    nativeToScVal(randomBytes(32), { type: "bytes" })]));
const proposal = await read(treasury, "proposal", [nativeToScVal(id, { type: "u64" })]);
check(proposal.proposer === wallet, `proposal ${id} stored with proposer ${wallet}`);
try {
  await invokeAsWallet("wallet proposes with a foreign key", treasury, "propose",
    [addr(wallet), addr(payer.publicKey()), i128(1n), nativeToScVal(randomBytes(32), { type: "bytes" })],
    Keypair.random());
  check(false, "foreign-key signature refused");
} catch (e) {
  check(!String(e.message).startsWith("FAIL"), `foreign-key signature refused (${String(e.message).split("\n")[0].slice(0, 120)})`);
}

console.log(`\ntreasury ${treasury}\nwallet   ${wallet}\nAll checks passed.`);

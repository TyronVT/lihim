import { Account, Address, Asset, Keypair, Networks, SorobanDataBuilder, nativeToScVal, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import type { Transaction } from "@stellar/stellar-sdk";
import { LihimTreasury } from "../src/client.js";
import type { Config, Proposal } from "../src/contract.js";

export const CONTRACT = "CCFNQTBE6TTGXDK6UAGGY5GCNVUBTJGC7L3VUZ6NY333HYHLCD3Q5GM4";
export const TOKEN = Asset.native().contractId(Networks.TESTNET);
export const ALICE = Keypair.fromRawEd25519Seed(new Uint8Array(32).fill(1));
export const BOB = Keypair.fromRawEd25519Seed(new Uint8Array(32).fill(2));

export const CONFIG: Config = {
  token: TOKEN,
  threshold: 2,
  cancel_quorum: 1,
  spend_cap: 100n,
  spend_period: 604_800n,
  voting_window: 60n,
  reveal_window: 60n,
  execution_delay: 30n,
  expiry: 300n,
};

export const PROPOSAL: Proposal = {
  id: 1n,
  proposer: ALICE.publicKey(),
  kind: { tag: "Payment", values: [{ recipient: BOB.publicKey(), amount: 5n }] },
  memo_hash: new Uint8Array(32).fill(7),
  threshold: 2,
  cancel_quorum: 1,
  execution_delay: 30n,
  expiry: 300n,
  created_at: 1000n,
  voting_ends: 1060n,
  reveal_ends: 1120n,
  commits: 1,
  approvals: 0,
  rejections: 0,
  approved_at: 0n,
  cancels: 0,
  status: { tag: "Voting", values: undefined },
};

/** What a contract function answers: a value, or `refuse(code)`. */
type Handler = (args: any[]) => unknown;
export const refuse = (code: number) => new Refusal(code);
class Refusal {
  constructor(readonly code: number) {}
}

/** An in-memory Soroban RPC for one treasury: answers calls from `handlers` and records what is sent. */
export class FakeRpc {
  sent: { fn: string; args: any[]; tx: Transaction }[] = [];
  /** Status the network reports for sent transactions. */
  outcome: "SUCCESS" | "FAILED" = "SUCCESS";
  nextProposalId = 3n;
  /** Ledger time, in seconds. By default inside PROPOSAL's reveal window. */
  closeTime = 1070n;
  /** An address whose authorization every call needs besides the fee payer's signature. */
  authorizer?: string;
  private lastResult?: xdr.ScVal;

  constructor(public handlers: Record<string, Handler> = {}) {}

  client(signer?: Keypair): LihimTreasury {
    return new LihimTreasury({
      contractId: CONTRACT,
      networkPassphrase: Networks.TESTNET,
      rpcUrl: "https://rpc.invalid",
      server: this as unknown as rpc.Server,
      ...(signer && { publicKey: signer.publicKey(), signTransaction: signer }),
    });
  }

  private decode(tx: Transaction): { fn: string; args: any[] } {
    const op = tx.operations[0] as any;
    if (op.func.type === "hostFunctionTypeCreateContractV2") {
      const { executable, constructorArgs } = op.func.createContractV2;
      const args = constructorArgs.map((a: xdr.ScVal) => scValToNative(a));
      return { fn: "__constructor", args: [...args, Buffer.from(executable.wasmHash.value).toString("hex")] };
    }
    const call = op.func.invokeContract;
    return { fn: call.functionName.toString(), args: call.args.map((a: xdr.ScVal) => scValToNative(a)) };
  }

  async getAccount(id: string) {
    return new Account(id, "1");
  }

  async simulateTransaction(tx: Transaction) {
    const { fn, args } = this.decode(tx);
    const handler = this.handlers[fn];
    if (!handler) throw new Error(`FakeRpc: no handler for ${fn}`);
    const value = handler(args);
    const base = { id: "1", latestLedger: 10, events: [], _parsed: true };
    if (value instanceof Refusal) return { ...base, error: `HostError: Error(Contract, #${value.code})` };
    const { spec } = this.client();
    let type = spec.getFunc(fn).outputs[0] as any;
    if (type?.type === "scSpecTypeResult") type = type.result.okType;
    if (fn === "__constructor") this.lastResult = new Address(CONTRACT).toScVal();
    else this.lastResult = type ? spec.nativeToScVal(value, type) : xdr.ScVal.scvVoid();
    const signed = (tx.operations[0] as any).auth ?? [];
    return {
      ...base,
      minResourceFee: "100",
      // A non-empty write footprint is what marks a call as one to sign and send.
      transactionData: new SorobanDataBuilder().setReadWrite([
        xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId: Keypair.random().xdrAccountId() })),
      ]),
      result: { auth: signed.length ? signed : this.auth(tx), retval: this.lastResult },
    };
  }

  private auth(tx: Transaction): xdr.SorobanAuthorizationEntry[] {
    if (!this.authorizer) return [];
    const { contractAddress, functionName, args } = (tx.operations[0] as any).func.invokeContract;
    const credentials = new xdr.SorobanAddressCredentials({
      address: new Address(this.authorizer).toScAddress(), nonce: 1n, signatureExpirationLedger: 0, signature: xdr.ScVal.scvVoid(),
    });
    const call = new xdr.InvokeContractArgs({ contractAddress, functionName, args });
    return [
      new xdr.SorobanAuthorizationEntry({
        credentials: xdr.SorobanCredentials.sorobanCredentialsAddress(credentials),
        rootInvocation: new xdr.SorobanAuthorizedInvocation({
          function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(call), subInvocations: [],
        }),
      }),
    ];
  }

  async getLatestLedger() {
    return { sequence: 10, closeTime: String(this.closeTime) };
  }

  /** The smallest wasm the SDK can read the contract's spec from. */
  async getContractWasmByHash() {
    const name = Buffer.from("contractspecv0");
    const content = Buffer.concat(this.client().spec.entries.map((entry) => entry.toXDR()));
    const size = (n: number) => [...Array(5)].map((_, i) => ((n >> (7 * i)) & 0x7f) | (i < 4 ? 0x80 : 0));
    const header = [0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, 0, ...size(1 + name.length + content.length), name.length];
    return Buffer.concat([Buffer.from(header), name, content]);
  }

  async sendTransaction(tx: Transaction) {
    this.sent.push({ ...this.decode(tx), tx });
    return { status: "PENDING", hash: `hash-${this.sent.length}`, latestLedger: 10, latestLedgerCloseTime: 0 };
  }

  async getTransaction() {
    return { status: this.outcome, returnValue: this.lastResult };
  }

  async getContractData() {
    return {
      val: { type: "contractData", contractData: { val: nativeToScVal(this.nextProposalId, { type: "u64" }) } },
    };
  }
}

import { Networks, nativeToScVal, rpc, scValToNative } from "@stellar/stellar-sdk";
import type { AssembledTransaction, ClientOptions, MethodOptions, Result } from "@stellar/stellar-sdk/contract";
import { Client, Errors, type Config, type Proposal, type ProposalStatus, type Spending } from "./contract.js";
import { getHistory, type History, type HistoryOptions } from "./history.js";

export const TESTNET = {
  networkPassphrase: Networks.TESTNET as string,
  rpcUrl: "https://soroban-testnet.stellar.org",
} as const;

/** A call the LihimTreasury contract refused, with its error code and name. */
export class TreasuryError extends Error {
  override name = "TreasuryError";
  constructor(
    readonly code: number,
    readonly reason: string,
  ) {
    super(`the treasury refused the call: ${reason} (contract error ${code})`);
  }
}

type Unwrapped<T> = T extends Result<infer V> ? V : T;

/** The value a read or a simulated call returns. Throws TreasuryError if the contract refuses it. */
export function resultOf<T>(tx: AssembledTransaction<T>): Unwrapped<T> {
  const { simulation } = tx;
  if (simulation && rpc.Api.isSimulationError(simulation)) {
    const code = Number(/Error\(Contract, #(\d+)\)/.exec(simulation.error)?.[1] ?? constructorError(tx));
    const known = (Errors as Record<number, { message: string }>)[code];
    if (known) throw new TreasuryError(code, known.message);
  }
  return unwrap(tx.result);
}

/** The host reports a refusal by the constructor as a general error. Its code is only in the diagnostic events. */
function constructorError({ options, simulation }: AssembledTransaction<unknown>): number | undefined {
  if (options.method !== "__constructor") return undefined;
  const topics = simulation!.events.flatMap(({ event }) => event.body.value.topics);
  return topics
    .filter((topic) => topic.type === "scvError")
    .map((topic) => scValToNative(topic) as { type: string; code: number })
    .find(({ type }) => type === "contract")?.code;
}

function unwrap<T>(result: T): Unwrapped<T> {
  const isResult = typeof result === "object" && result !== null && "unwrap" in result;
  return (isResult ? (result as unknown as Result<unknown>).unwrap() : result) as Unwrapped<T>;
}

export interface Sent<T> {
  result: T;
  hash: string;
}

/**
 * Signs the authorization of a member who is not the account paying the fee,
 * such as a contract account (C..). Usually
 * `(tx) => tx.signAuthEntries({ address: member, ... })`.
 */
export type Authorize = (tx: AssembledTransaction<any>) => Promise<unknown>;

/**
 * Sign a call with the client's own signer, send it and wait for it. A call the
 * contract would refuse throws TreasuryError and is never sent.
 */
export async function send<T>(tx: AssembledTransaction<T>, authorize?: Authorize): Promise<Sent<Unwrapped<T>>> {
  resultOf(tx);
  if (authorize) {
    await authorize(tx);
    await tx.simulate(); // checks the signature, and adds what verifying it costs
    resultOf(tx);
  } else {
    // The Stellar SDK sends a call with a C.. address's signature missing, and it then fails on-chain.
    const missing = tx.needsNonInvokerSigningBy();
    if (missing.length) throw new Error(`${missing.join(", ")} must authorize this call first: pass \`authorize\``);
  }
  const sent = await tx.signAndSend();
  const hash = sent.sendTransactionResponse!.hash;
  if (sent.getTransactionResponse?.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
    throw new Error(`transaction ${hash} failed on-chain; check the treasury's status and try again`);
  }
  return { result: unwrap(sent.result), hash };
}

/** Everything here is read from contract state, not from events. */
export interface TreasuryStatus {
  contractId: string;
  config: Config;
  members: string[];
  balance: bigint;
  /** The current spend period: what was paid in it and what the cap still allows. */
  spending: Spending;
  /** Proposals created so far. Their ids run from 1 to this number. */
  proposalCount: bigint;
}

export interface ProposalState extends Omit<Proposal, "status"> {
  /** As of the current ledger time. */
  phase: ProposalStatus["tag"];
  /** When the delay ends and when the proposal expires. Set once it is approved. */
  executable_from?: bigint;
  expires_at?: bigint;
}

/** Give `signTransaction` (a Keypair or a wallet's function) and `publicKey` to send calls; reads need neither. */
export type TreasuryOptions = ClientOptions;

export type CreateOptions = Omit<TreasuryOptions, "contractId"> &
  MethodOptions & {
    /** Hash of the LihimTreasury wasm, already uploaded to the network. */
    wasmHash: string;
  };

/**
 * A LihimTreasury contract. Every entrypoint is a typed method that builds and
 * simulates a call (`deposit`, `propose`, `commit`, ...); pass it to `send`.
 * The member signs with their own key or wallet: there is no relay or server.
 */
export class LihimTreasury extends Client {
  /** Deploy a new treasury. Its settings are checked by the contract's constructor. */
  static async create(
    args: { members: string[]; config: Config },
    options: CreateOptions,
  ): Promise<{ treasury: LihimTreasury; hash: string }> {
    const { result, hash } = await send(await Client.deploy(args, options));
    const { wasmHash: _, ...clientOptions } = options;
    return { treasury: new LihimTreasury({ ...clientOptions, contractId: result.options.contractId }), hash };
  }

  async getTreasuryStatus(): Promise<TreasuryStatus> {
    const [config, members, balance, spending, nextId] = await Promise.all([
      this.config().then(resultOf),
      this.members().then(resultOf),
      this.balance().then(resultOf),
      this.spending().then(resultOf),
      // The contract has no function for the count, so read its storage entry.
      this.server.getContractData(this.options.contractId, nativeToScVal(["NextProposalId"], { type: "symbol" })),
    ]);
    if (nextId.val.type !== "contractData") throw new Error("unexpected ledger entry for NextProposalId");
    const proposalCount = (scValToNative(nextId.val.contractData.val) as bigint) - 1n;
    return { contractId: this.options.contractId, config, members, balance, spending, proposalCount };
  }

  async getProposalStatus(id: bigint): Promise<ProposalState> {
    const { status, ...proposal } = resultOf(await this.proposal({ proposal_id: id }));
    if (proposal.approved_at === 0n) return { ...proposal, phase: status.tag };
    const executable_from = proposal.approved_at + proposal.execution_delay;
    return { ...proposal, phase: status.tag, executable_from, expires_at: executable_from + proposal.expiry };
  }

  /** Recent events. The RPC keeps them for a limited time: see `History.truncated`. */
  getHistory(options: HistoryOptions = {}): Promise<History> {
    return getHistory(this.server, this.options.contractId, options);
  }

  private get server(): rpc.Server {
    return this.options.server!; // the Stellar SDK's client always sets it
  }
}

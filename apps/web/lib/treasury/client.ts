import { LihimTreasury, NATIVE_TOKEN, TESTNET, type TreasuryStatus } from "@lihim/treasury";
import { Address, Contract, StrKey, TransactionBuilder, Account, rpc, scValToNative } from "@stellar/stellar-sdk";
import type { SignTransaction } from "@stellar/stellar-sdk/contract";
import { env } from "@/lib/env";
import { NotTreasuryError } from "./errors";

export const NETWORK = {
  rpcUrl: env.stellarRpcUrl || TESTNET.rpcUrl,
  networkPassphrase: env.stellarNetworkPassphrase || TESTNET.networkPassphrase,
} as const;

/** The released LihimTreasury wasm (contracts/lihim-treasury/RELEASE.md). */
export const WASM_HASH = "78e40cac01cfb2ed82e7b2b869f9c9310bd35ad4fb817dd8348e6db176ac6094";

export const server = new rpc.Server(NETWORK.rpcUrl);

/** All the treasury screens know about a wallet. `signTransaction` rejects if it cannot sign for `address`. */
export interface Signer {
  address: string;
  signTransaction: SignTransaction;
}

/** Reads need no signer. Calls that are sent do. */
export function openTreasury(contractId: string, signer?: Signer): LihimTreasury {
  return new LihimTreasury({
    ...NETWORK,
    contractId,
    ...(signer && { publicKey: signer.address, signTransaction: signer.signTransaction }),
  });
}

export interface Token {
  id: string;
  /** "XLM", or the asset's code. Anyone can issue a code, so show `issuer` where it matters. */
  code: string;
  issuer: string | null;
}

export interface LoadedTreasury {
  status: TreasuryStatus;
  token: Token;
}

/** A contract's instance, or undefined if there is no such contract. Other failures are thrown. */
async function instanceOf(contractId: string) {
  try {
    return await server.getContractInstance(contractId);
  } catch (error) {
    if ((error as { code?: unknown }).code === 404) return undefined;
    throw error;
  }
}

/**
 * Reads a treasury. A contract that runs any other code is refused, because a link can point
 * to a contract that only looks like a treasury and keeps what is deposited.
 */
export async function loadTreasury(contractId: string): Promise<LoadedTreasury> {
  if (!StrKey.isValidContract(contractId)) throw new NotTreasuryError("invalidId");
  const instance = await instanceOf(contractId);
  if (!instance) throw new NotTreasuryError("missing");
  const { executable } = instance;
  if (executable.type !== "contractExecutableWasm" || String(executable.wasmHash) !== WASM_HASH) {
    throw new NotTreasuryError("otherContract");
  }
  const status = await openTreasury(contractId).getTreasuryStatus();
  return { status, token: (await loadToken(status.config.token)) ?? { id: status.config.token, code: "tokens", issuer: null } };
}

/** A Stellar Asset Contract's asset, or null if `id` is not one. These always have 7 decimals. */
export async function loadToken(id: string): Promise<Token | null> {
  if (id === NATIVE_TOKEN) return { id, code: "XLM", issuer: null };
  const instance = await instanceOf(id);
  if (instance?.executable.type !== "contractExecutableStellarAsset") return null;
  const metadata = instance.storage?.find(({ key }) => scValToNative(key) === "METADATA");
  if (!metadata) return null;
  const { name } = scValToNative(metadata.val) as { name: string };
  if (name === "native") return { id, code: "XLM", issuer: null };
  const [code = "", issuer = ""] = name.split(":");
  return { id, code, issuer };
}

/** What `address` holds of a token. Throws the token contract's refusal, such as a missing trustline. */
export async function tokenBalance(tokenId: string, address: string): Promise<bigint> {
  // A read is only simulated, so its source account does not have to exist.
  const source = new Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0");
  const tx = new TransactionBuilder(source, { fee: "100", networkPassphrase: NETWORK.networkPassphrase })
    .addOperation(new Contract(tokenId).call("balance", new Address(address).toScVal()))
    .setTimeout(0)
    .build();
  const simulation = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(simulation)) throw new Error(simulation.error);
  return scValToNative(simulation.result!.retval) as bigint;
}

/** Close time of the latest ledger, in seconds. The contract's windows follow this clock. */
export async function ledgerTime(): Promise<bigint> {
  return BigInt((await server.getLatestLedger()).closeTime);
}

const EXPLORER = "https://stellar.expert/explorer/testnet";
export const explorerUrl = {
  transaction: (hash: string) => `${EXPLORER}/tx/${hash}`,
  contract: (id: string) => `${EXPLORER}/contract/${id}`,
  account: (id: string) => `${EXPLORER}/account/${id}`,
} as const;

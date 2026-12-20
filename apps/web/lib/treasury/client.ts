import { LihimTreasury, NATIVE_TOKEN, TESTNET, type TreasuryStatus } from "@lihim/treasury";
import { Address, Contract, Keypair, StrKey, TransactionBuilder, Account, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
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
 * to a contract that only looks like a treasury and keeps what is deposited. So is one whose token
 * is not a Stellar Asset Contract: the treasury does not check its token, and the signature for a
 * deposit also covers any other transfer that the token's own code makes.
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
  const token = await loadToken(status.config.token);
  if (!token) throw new NotTreasuryError("otherToken");
  return { status, token };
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

async function readToken(tokenId: string, method: "balance" | "authorized", address: string): Promise<unknown> {
  // A read is only simulated, so its source account does not have to exist.
  const source = new Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0");
  const tx = new TransactionBuilder(source, { fee: "100", networkPassphrase: NETWORK.networkPassphrase })
    .addOperation(new Contract(tokenId).call(method, new Address(address).toScVal()))
    .setTimeout(0)
    .build();
  const simulation = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(simulation)) throw new Error(simulation.error);
  return scValToNative(simulation.result!.retval);
}

/** What `address` holds of a token. Throws the token contract's refusal, such as a missing trustline. */
export async function tokenBalance(tokenId: string, address: string): Promise<bigint> {
  return (await readToken(tokenId, "balance", address)) as bigint;
}

/** Whether `address` can hold a token: it has a trustline if it needs one, and the issuer did not block it. */
export async function canHoldToken(tokenId: string, address: string): Promise<boolean> {
  try {
    return (await readToken(tokenId, "authorized", address)) as boolean;
  } catch (error) {
    if ((error as Error).message.includes("Error(Contract, #13)")) return false;
    throw error;
  }
}

/** Whether Testnet has this account or contract. */
export async function addressExists(address: string): Promise<boolean> {
  if (StrKey.isValidContract(address)) return (await instanceOf(address)) !== undefined;
  // Not `getAccount`: it also says "Account not found" when the network fails.
  const accountId = Keypair.fromPublicKey(address).xdrPublicKey();
  const { entries } = await server.getLedgerEntries(xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId })));
  return entries.length > 0;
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

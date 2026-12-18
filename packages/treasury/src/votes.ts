import { Address, hash, nativeToScVal } from "@stellar/stellar-sdk";
import { TreasuryError, resultOf, send, type Authorize, type LihimTreasury, type Sent } from "./client.js";
import { Errors } from "./contract.js";

/** A vote as the member keeps it until the reveal. The salt is secret: it is all that hides the choice. */
export interface SealedVote {
  contractId: string;
  proposalId: bigint;
  member: string;
  approve: boolean;
  salt: Uint8Array;
}

export type VoteKey = Pick<SealedVote, "contractId" | "proposalId" | "member">;

/**
 * Where sealed votes wait for the reveal. A store only ever adds: if a commit
 * times out and the member commits again, the first one may still land, so both
 * salts have to survive. `add` must not resolve before the vote is safely stored.
 */
export interface VoteStore {
  add(vote: SealedVote): Promise<void>;
  /** Every vote saved under this key; empty if there is none. */
  list(key: VoteKey): Promise<SealedVote[]>;
}

/** The saved salt for a sealed vote is gone, so the vote cannot be revealed from here. */
export class LostSaltError extends Error {
  override name = "LostSaltError";
  constructor({ proposalId, member }: Pick<SealedVote, "proposalId" | "member">) {
    super(
      `no saved salt on this machine matches the sealed vote of ${member} on proposal ${proposalId}. ` +
        "Without its salt the vote cannot be revealed, and it will count as an abstention. " +
        "If you committed from another machine, reveal from that one.",
    );
  }
}

/** 32 fresh random bytes. Every commitment needs its own. */
export function randomSalt(): Uint8Array {
  return globalThis.crypto.getRandomValues(new Uint8Array(32));
}

/** The commitment the contract recomputes at the reveal: sha256(proposal_id || member || choice || salt). */
export function computeCommitment(vote: Omit<SealedVote, "contractId">): Uint8Array {
  if (vote.salt.length !== 32) throw new Error(`a salt must be 32 bytes, not ${vote.salt.length}`);
  return hash(
    Uint8Array.from([
      // The XDR of a u64 ScVal is a 4-byte tag, then the number in big-endian.
      ...nativeToScVal(vote.proposalId, { type: "u64" }).toXDR().slice(4),
      ...new Address(vote.member).toScVal().toXDR(),
      vote.approve ? 1 : 0,
      ...vote.salt,
    ]),
  );
}

/**
 * Seal a vote and commit it. The salt is saved before the transaction is sent,
 * so a commit that lands can always be revealed from the same store.
 */
export async function commitVote(
  treasury: LihimTreasury,
  store: VoteStore,
  vote: { member: string; proposalId: bigint; approve: boolean },
  authorize?: Authorize,
): Promise<Sent<void>> {
  const { member, proposalId, approve } = vote;
  const salt = randomSalt();
  const commitment = computeCommitment({ proposalId, member, approve, salt });
  const tx = await treasury.commit({ member, proposal_id: proposalId, commitment });
  resultOf(tx); // a commit the contract refuses is not worth saving
  await store.add({ contractId: treasury.options.contractId, proposalId, member, approve, salt });
  return send(tx, authorize);
}

/**
 * Open the member's sealed vote with the choice and salt saved by `commitVote`.
 * Building the reveal already shows both to the RPC, so it first checks that
 * reveals are open: too early would unseal the vote, too late would expose it for nothing.
 */
export async function revealVote(
  treasury: LihimTreasury,
  store: VoteStore,
  { member, proposalId }: { member: string; proposalId: bigint },
  authorize?: Authorize,
): Promise<Sent<void> & { approve: boolean }> {
  const proposal = resultOf(await treasury.proposal({ proposal_id: proposalId }));
  if (proposal.status.tag === "Voting") throw new TreasuryError(312, Errors[312].message);
  const onChain = resultOf(await treasury.vote({ proposal_id: proposalId, member }));
  // Checked before the store: with nothing left to reveal, no salt has been lost.
  if (!onChain) throw new TreasuryError(314, Errors[314].message);
  if (onChain.tag === "Revealed") throw new TreasuryError(315, Errors[315].message);

  const { closeTime } = await treasury.options.server!.getLatestLedger();
  if (BigInt(closeTime) >= proposal.reveal_ends) throw new TreasuryError(313, Errors[313].message);

  const [commitment] = onChain.values;
  const saved = await store.list({ contractId: treasury.options.contractId, proposalId, member });
  const match = saved.find((vote) => toHex(computeCommitment({ ...vote, proposalId, member })) === toHex(commitment));
  if (!match) throw new LostSaltError({ proposalId, member });

  const { approve, salt } = match;
  try {
    const tx = await treasury.reveal({ member, proposal_id: proposalId, approve, salt });
    return { ...(await send(tx, authorize)), approve };
  } catch (error) {
    // An RPC may put the call's arguments, salt included, in the text of a failed simulation.
    const hex = toHex(salt);
    if (error instanceof Error && error.message.includes(hex)) {
      throw new Error(error.message.replaceAll(hex, "<salt>"));
    }
    throw error;
  }
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

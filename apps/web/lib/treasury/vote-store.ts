import { computeCommitment, type SealedVote, type Vote, type VoteKey, type VoteStore } from "@lihim/treasury";

const DB = "lihim:treasury-votes";
const VOTES = "votes";

/** The vote is not in this browser, so `commitVote` sends nothing. */
export class VoteNotSavedError extends Error {
  override name = "VoteNotSavedError";
}

/** IndexedDB cannot have a bigint in a key. The commitment is in the key, so two votes never share one. */
type StoredVote = Omit<SealedVote, "proposalId"> & { proposalId: string; commitment: string };

export const toHex = (bytes: Uint8Array): string => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore(VOTES, { keyPath: ["contractId", "proposalId", "member", "commitment"] });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function add(vote: SealedVote): Promise<void> {
  // Without this, a browser that needs space can delete the votes. Firefox asks the user, so do not wait for it.
  void navigator.storage?.persist?.().catch(() => {});
  try {
    const stored: StoredVote = { ...vote, proposalId: String(vote.proposalId), commitment: toHex(computeCommitment(vote)) };
    const db = await openDatabase();
    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction(VOTES, "readwrite", { durability: "strict" });
        // Not the request's "success": the browser can still fail to write after it.
        transaction.oncomplete = () => resolve();
        transaction.onabort = () => reject(transaction.error);
        transaction.objectStore(VOTES).add(stored);
      });
    } finally {
      db.close();
    }
  } catch {
    throw new VoteNotSavedError(); // without the cause, which must not bring the vote into a log
  }
}

async function list({ contractId, proposalId, member }: VoteKey): Promise<SealedVote[]> {
  const db = await openDatabase();
  try {
    const key = [contractId, String(proposalId), member];
    const stored = await new Promise<StoredVote[]>((resolve, reject) => {
      // In the order of IndexedDB keys, an array comes after every string.
      const request = db.transaction(VOTES).objectStore(VOTES).getAll(IDBKeyRange.bound(key, [...key, []]));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return stored.map(({ approve, salt }) => ({ contractId, proposalId, member, approve, salt }));
  } finally {
    db.close();
  }
}

/** Keeps sealed votes in this browser, and only there. It only adds: no vote is changed or deleted. */
export const voteStore: VoteStore = { add, list };

/** The commitment of a vote that is still sealed, or null. */
export const commitmentOf = (vote: Vote | undefined): string | null => (vote?.tag === "Committed" ? toHex(vote.values[0]) : null);

/** The saved vote that opens `commitment`, or null if this browser does not have it. */
export async function findSavedVote(key: VoteKey, commitment: string): Promise<SealedVote | null> {
  return (await list(key)).find((vote) => toHex(computeCommitment(vote)) === commitment) ?? null;
}

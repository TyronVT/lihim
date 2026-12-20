import { computeCommitment, type SealedVote, type VoteKey } from "@lihim/treasury";
import { toHex } from "./vote-store";

const FORMAT = "lihim-treasury-vote";
const VERSION = 1;
const MAX_BYTES = 10_000;

/** Why a backup file is refused. It never says what is in the file. */
export class BackupError extends Error {
  override name = "BackupError";
  constructor(readonly reason: "invalid" | "otherTreasury" | "otherProposal" | "otherMember" | "otherVote") {
    super(`backup refused: ${reason}`);
  }
}

/** The vote with its secret. After the marker come the fields of the CLI's own vote files. */
export function backupText({ contractId, proposalId, member, approve, salt }: SealedVote): string {
  const file = { format: FORMAT, version: VERSION, contractId, proposalId: String(proposalId), member, approve, salt: toHex(salt) };
  return `${JSON.stringify(file, null, 2)}\n`;
}

/** Starts a download. The name of the file does not tell the choice. */
export function downloadBackup(vote: SealedVote): void {
  const url = URL.createObjectURL(new Blob([backupText(vote)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `lihim-sealed-vote-${vote.contractId.slice(0, 8)}-proposal-${vote.proposalId}-${vote.member.slice(0, 8)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000); // Safari reads it after the click
}

/** The vote in a backup file, if it is the one that opens `expected.commitment`. Also takes a vote file of the CLI. */
export function parseBackup(text: string, expected: VoteKey & { commitment: string }): SealedVote {
  let file: Record<string, unknown> | null;
  try {
    file = JSON.parse(text);
  } catch {
    throw new BackupError("invalid"); // a parse error quotes the file, and with it the secret
  }
  const { format = FORMAT, version = VERSION, contractId, proposalId, member, approve, salt } = file ?? {};
  if (
    format !== FORMAT ||
    version !== VERSION ||
    typeof contractId !== "string" ||
    typeof proposalId !== "string" ||
    typeof member !== "string" ||
    typeof approve !== "boolean" ||
    typeof salt !== "string" ||
    !/^[0-9a-f]{64}$/.test(salt)
  ) {
    throw new BackupError("invalid");
  }
  if (contractId !== expected.contractId) throw new BackupError("otherTreasury");
  if (proposalId !== String(expected.proposalId)) throw new BackupError("otherProposal");
  if (member !== expected.member) throw new BackupError("otherMember");
  const bytes = Uint8Array.from(salt.match(/../g)!, (byte) => parseInt(byte, 16));
  const vote: SealedVote = { contractId, proposalId: expected.proposalId, member, approve, salt: bytes };
  if (toHex(computeCommitment(vote)) !== expected.commitment) throw new BackupError("otherVote");
  return vote;
}

export async function readBackup(file: File, expected: VoteKey & { commitment: string }): Promise<SealedVote> {
  if (file.size > MAX_BYTES) throw new BackupError("invalid");
  return parseBackup(await file.text(), expected);
}

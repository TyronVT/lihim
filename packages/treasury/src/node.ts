import { mkdir, open, readFile, readdir, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { StrKey } from "@stellar/stellar-sdk";
import { computeCommitment, type SealedVote, type VoteKey, type VoteStore } from "./votes.js";

/** Keeps sealed votes on disk, one file per vote, readable only by the current user. */
export class FileVoteStore implements VoteStore {
  constructor(
    readonly dir: string = join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "lihim-treasury", "votes"),
  ) {}

  async add(vote: SealedVote): Promise<void> {
    const path = join(this.dir, fileName(vote));
    const text = serialize(vote);
    await mkdir(this.dir, { recursive: true, mode: 0o700 });
    let file;
    try {
      file = await open(path, "wx", 0o600);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      if ((await readFile(path, "utf8")) === text) return;
      throw new Error(`${path} already exists with different content and was left as it is`);
    }
    try {
      await file.writeFile(text);
      await file.sync(); // the commitment goes on-chain next, and is useless if a crash loses its salt
    } catch (error) {
      await rm(path, { force: true });
      throw error;
    } finally {
      await file.close();
    }
  }

  async list(key: VoteKey): Promise<SealedVote[]> {
    const prefix = filePrefix(key);
    const names = await readdir(this.dir).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return [];
      throw error;
    });
    // Copies and backups a user made have other names and are left alone.
    const saved = names.filter((name) => name.startsWith(prefix) && /^[0-9a-f]{16}\.json$/.test(name.slice(prefix.length)));
    const reads = await Promise.allSettled(saved.map((name) => this.read(name)));
    const votes = reads.flatMap((read) => (read.status === "fulfilled" ? [read.value] : []));
    // A damaged file must not block the reveal of a good one next to it.
    const damaged = reads.find((read) => read.status === "rejected");
    if (damaged && !votes.length) throw damaged.reason;
    return votes;
  }

  private async read(name: string): Promise<SealedVote> {
    const path = join(this.dir, name);
    const text = await readFile(path, "utf8");
    try {
      const { contractId, proposalId, member, approve, salt } = JSON.parse(text);
      const vote = { contractId, proposalId: BigInt(proposalId), member, approve, salt: fromHex(salt) };
      // The name holds part of the commitment, so this also catches a changed choice or salt.
      if (typeof approve === "boolean" && fileName(vote) === name) return vote;
    } catch {
      // Fall through: a parse error quotes the file, and with it the salt.
    }
    throw new Error(`the saved vote in ${path} is damaged and cannot be read`);
  }
}

function filePrefix({ contractId, proposalId, member }: VoteKey): string {
  if (!StrKey.isValidContract(contractId)) throw new Error(`not a contract address: ${contractId}`);
  if (!StrKey.isValidEd25519PublicKey(member) && !StrKey.isValidContract(member)) {
    throw new Error(`not a member address: ${member}`);
  }
  return `${contractId}-${proposalId}-${member}-`;
}

function fileName(vote: SealedVote): string {
  return `${filePrefix(vote)}${Buffer.from(computeCommitment(vote)).toString("hex").slice(0, 16)}.json`;
}

function serialize({ contractId, proposalId, member, approve, salt }: SealedVote): string {
  const json = { contractId, proposalId: String(proposalId), member, approve, salt: Buffer.from(salt).toString("hex") };
  return `${JSON.stringify(json, null, 2)}\n`;
}

function fromHex(hex: string): Uint8Array {
  return Uint8Array.from(Buffer.from(hex, "hex"));
}

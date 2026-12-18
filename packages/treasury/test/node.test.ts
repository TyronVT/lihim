import { mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FileVoteStore } from "../src/node.js";
import type { SealedVote } from "../src/votes.js";
import { ALICE, BOB, CONTRACT } from "./fake-rpc.js";

const vote: SealedVote = {
  contractId: CONTRACT, proposalId: 1n, member: ALICE.publicKey(), approve: true, salt: new Uint8Array(32).fill(0xab),
};
const again: SealedVote = { ...vote, approve: false, salt: new Uint8Array(32).fill(2) };
const saltHex = "ab".repeat(32);

let root: string;
let store: FileVoteStore;
const onlyFile = async () => join(store.dir, (await readdir(store.dir))[0]!);

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "lihim-votes-"));
  store = new FileVoteStore(join(root, "lihim-treasury", "votes"));
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true });
});

describe("commitment and salt helpers (SOW SDK capability 2): votes saved on disk", () => {
  it("gives back every vote saved under a key, and only those", async () => {
    expect(await store.list(vote)).toEqual([]);
    await store.add(vote);
    await store.add(again);
    await store.add({ ...vote, proposalId: 11n });
    await store.add({ ...vote, member: BOB.publicKey() });
    const saved = await store.list(vote);
    expect(saved).toHaveLength(2);
    expect(saved).toEqual(expect.arrayContaining([vote, again]));
  });

  it("keeps the folder and the files private to the user", async () => {
    await store.add(vote);
    expect((await stat(store.dir)).mode & 0o777).toBe(0o700);
    expect((await stat(await onlyFile())).mode & 0o777).toBe(0o600);
  });

  it("never overwrites a file", async () => {
    await store.add(vote);
    await store.add(vote);
    expect(await store.list(vote)).toEqual([vote]);

    await writeFile(await onlyFile(), "something else");
    await expect(store.add(vote)).rejects.toThrow("already exists");
    expect(await readFile(await onlyFile(), "utf8")).toBe("something else");
  });

  it.each([
    ["cut short", (text: string) => text.slice(0, -10)],
    ["with a changed choice", (text: string) => text.replace("true", "false")],
    ["with a changed salt", (text: string) => text.replace("abab", "abac")],
  ])("names a file %s, without showing the salt", async (_, damage) => {
    await store.add(vote);
    const path = await onlyFile();
    await writeFile(path, damage(await readFile(path, "utf8")));
    const error = await store.list(vote).catch((e) => e);
    expect(error.message).toContain(path);
    expect(error.message).not.toContain(saltHex.slice(0, 8));
  });

  it("still gives back a good vote next to a damaged one, and ignores copies", async () => {
    await store.add(vote);
    const path = await onlyFile();
    await writeFile(`${path}.bak`, "");
    await writeFile(path.replace(".json", " copy.json"), "");
    await writeFile(path.replace(/[0-9a-f]{16}\.json$/, `${"0".repeat(16)}.json`), "");
    expect(await store.list(vote)).toEqual([vote]);
  });

  it("refuses anything but Stellar addresses in a path", async () => {
    await expect(store.add({ ...vote, contractId: "../../x" })).rejects.toThrow("not a contract address");
    await expect(store.list({ ...vote, member: "../../x" })).rejects.toThrow("not a member address");
    expect(await readdir(root)).toEqual([]);
  });

  it("uses the user's config folder by default", () => {
    vi.stubEnv("XDG_CONFIG_HOME", root);
    expect(new FileVoteStore().dir).toBe(join(root, "lihim-treasury", "votes"));
    vi.stubEnv("XDG_CONFIG_HOME", "");
    expect(new FileVoteStore().dir).toBe(join(homedir(), ".config", "lihim-treasury", "votes"));
  });
});

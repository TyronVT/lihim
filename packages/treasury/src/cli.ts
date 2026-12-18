#!/usr/bin/env node
import { execFile } from "node:child_process";
import { realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";
import { Keypair, StrKey, TransactionBuilder, hash as sha256, rpc } from "@stellar/stellar-sdk";
import { AssembledTransaction, SentTransaction, basicNodeSigner } from "@stellar/stellar-sdk/contract";
import { LihimTreasury, TESTNET, TreasuryError, resultOf, send, type ProposalState } from "./client.js";
import type { Config } from "./contract.js";
import {
  NATIVE_TOKEN, UsageError, describeEvent, describeSettings, formatAmount, formatDuration, formatTime, parseAmount,
  parseDuration, toHex,
} from "./format.js";
import type { TreasuryEvent } from "./history.js";
import { FileVoteStore } from "./node.js";
import { commitVote, revealVote } from "./votes.js";

/** Version 0.1.0 of unverified/lihim-treasury in the Stellar Registry. */
const DEFAULT_WASM_HASH = "78e40cac01cfb2ed82e7b2b869f9c9310bd35ad4fb817dd8348e6db176ac6094";
const EXPLORER = "https://stellar.expert/explorer/testnet";
/** How many of the newest proposals `status` reads to find the open ones. */
const NEWEST = 20n;
const OPEN_PHASES = ["Voting", "Revealing", "Approved", "Executable"];

export interface Deps {
  env: NodeJS.ProcessEnv;
  out(line: string): void;
  err(line: string): void;
  server(rpcUrl: string): rpc.Server;
  store: FileVoteStore;
}

interface Command {
  about: string;
  usage: string;
  /** Every flag of this command besides the shared ones. */
  flags: Record<string, string>;
  example: string;
  run(session: Session): Promise<void>;
}

const PROPOSAL_FLAG = { proposal: "ID        The proposal's number" };

const COMMANDS: Record<string, Command> = {
  create: {
    about: "Deploy a new treasury. You pay the fee and need not be a member yourself.",
    usage:
      "--members G..,G..,C.. --threshold M --cancel-quorum Q --cap AMOUNT --period 7d\n" +
      "         --voting 1d --reveal 1d --delay 1d --expiry 7d [--token C..|native] [--wasm-hash HEX]",
    flags: {
      members: "LIST       2 to 20 addresses, separated by commas",
      threshold: "M        Revealed approvals a proposal needs to pass",
      "cancel-quorum": "Q    Cancel votes that stop an approved proposal during its delay",
      cap: "AMOUNT         Most that may be paid out in one period",
      period: "TIME        Length of the cap's period",
      voting: "TIME        How long members can commit sealed votes",
      reveal: "TIME        How long they can then reveal them",
      delay: "TIME         Wait between approval and the earliest execution",
      expiry: "TIME        How long a proposal can be executed after its delay",
      token: "C..|native   The Stellar Asset Contract it holds. Default: native (test XLM)",
      "wasm-hash": "HEX      Contract code to deploy. Default: LihimTreasury 0.1.0",
    },
    example:
      "--members GA..,GB..,GC.. --threshold 2 --cancel-quorum 2 --cap 100 \\\n" +
      "    --period 7d --voting 1d --reveal 1d --delay 1d --expiry 7d --identity alice",
    async run(s) {
      const members = s.flag("members").split(",").map((m) => address(m.trim(), "--members"));
      const token = s.values.token === undefined || s.values.token === "native" ? NATIVE_TOKEN : contract(s.flag("token"), "--token");
      const config: Config = {
        token,
        threshold: count(s.flag("threshold"), "--threshold", members.length),
        cancel_quorum: count(s.flag("cancel-quorum"), "--cancel-quorum", members.length),
        spend_cap: parseAmount(s.flag("cap"), "--cap"),
        spend_period: parseDuration(s.flag("period"), "--period"),
        voting_window: parseDuration(s.flag("voting"), "--voting"),
        reveal_window: parseDuration(s.flag("reveal"), "--reveal"),
        execution_delay: parseDuration(s.flag("delay"), "--delay"),
        expiry: parseDuration(s.flag("expiry"), "--expiry"),
      };
      const wasmHash = (s.values["wasm-hash"] as string | undefined) ?? DEFAULT_WASM_HASH;
      if (!/^[0-9a-f]{64}$/i.test(wasmHash)) throw new UsageError("--wasm-hash must be 64 hex characters");

      const { server, options } = await s.connect(true);
      // The contract does not check its token, and the token can never be changed.
      if (token !== NATIVE_TOKEN) {
        const instance = await server.getContractInstance(token).catch(() => undefined);
        if (instance?.executable.type !== "contractExecutableStellarAsset") {
          throw new Error(`${token} is not a Stellar Asset Contract on Testnet, so a treasury cannot hold it.`);
        }
      }
      const { treasury, hash } = await LihimTreasury.create({ members, config }, { ...options, wasmHash });
      const { contractId } = treasury.options;
      s.out(`Created treasury ${contractId}`);
      s.sent(hash);
      s.out(`\nUse it in the other commands:\n  export LIHIM_TREASURY=${contractId}`);
      s.out("\nNext: put test tokens in it with `lihim-treasury deposit --amount AMOUNT`.");
    },
  },

  deposit: {
    about: "Move tokens from your account into the treasury. Anyone can deposit, member or not.",
    usage: "--amount AMOUNT",
    flags: { amount: "AMOUNT      In token units, up to 7 decimals" },
    example: "--amount 25.5 --identity alice",
    async run(s) {
      const amount = parseAmount(s.flag("amount"));
      const { treasury, member, unit } = await s.open(true);
      const { hash } = await send(await treasury.deposit({ from: member, amount }));
      s.out(`Deposited ${formatAmount(amount)} ${unit}.`);
      s.sent(hash);
      s.out("\nNext: a member can propose a payment with `lihim-treasury propose`.");
    },
  },

  propose: {
    about: "Propose a payment from the treasury. Voting opens at once.",
    usage: "--to ADDRESS --amount AMOUNT --memo TEXT",
    flags: {
      to: "ADDRESS         Who gets paid (G.. or C..)",
      amount: "AMOUNT      In token units, up to 7 decimals",
      memo: "TEXT          What it is for. Only its SHA-256 hash goes on-chain: share the text yourself",
    },
    example: '--to GB.. --amount 10 --memo "Venue deposit, invoice 42" --identity alice',
    async run(s) {
      const recipient = address(s.flag("to"), "--to");
      const amount = parseAmount(s.flag("amount"));
      const memo_hash = sha256(new TextEncoder().encode(s.flag("memo")));
      const { treasury, member, unit } = await s.open(true);
      const { result: id, hash } = await send(await treasury.propose({ member, recipient, amount, memo_hash }));
      s.out(`Created proposal ${id}: pay ${formatAmount(amount)} ${unit} to ${recipient}`);
      s.sent(hash);
      s.out(`\nMemo hash (SHA-256): ${toHex(memo_hash)}`);
      s.out("Only this hash is on-chain. Send the members the exact memo text, so they can check it.");
      s.id = id;
      await s.next();
    },
  },

  commit: {
    about: "Commit a sealed vote on a proposal. Your choice stays hidden until you reveal it.",
    usage: "--proposal ID (--approve | --reject)",
    flags: { ...PROPOSAL_FLAG, approve: "           Vote for it", reject: "            Vote against it" },
    example: "--proposal 1 --approve --identity alice",
    async run(s) {
      const proposalId = s.proposal();
      const { approve, reject } = s.values;
      if (Boolean(approve) === Boolean(reject)) throw new UsageError("give either --approve or --reject");
      const { treasury, member } = await s.open(true);
      const { hash } = await commitVote(treasury, s.deps.store, { member, proposalId, approve: Boolean(approve) });
      s.out(`Committed your sealed vote on proposal ${proposalId}.`);
      s.sent(hash);
      s.out(`\nYour choice and its secret salt are saved on this computer, in`);
      s.out(`  ${join(s.deps.store.dir, `${treasury.options.contractId}-${proposalId}-${member}-*.json`)}`);
      s.out("Keep that file private, and keep it until you reveal: without it your vote cannot be opened.");
      await s.next();
    },
  },

  reveal: {
    about: "Reveal your sealed vote, using the choice and salt that `commit` saved on this computer.",
    usage: "--proposal ID",
    flags: PROPOSAL_FLAG,
    example: "--proposal 1 --identity alice",
    async run(s) {
      const proposalId = s.proposal();
      const { treasury, member } = await s.open(true);
      const { approve, hash } = await revealVote(treasury, s.deps.store, { member, proposalId });
      s.out(`Revealed your vote on proposal ${proposalId}: ${approve ? "approve" : "reject"}.`);
      s.sent(hash);
      await s.next();
    },
  },

  cancel: {
    about: "Vote to cancel an approved proposal during its execution delay. Enough cancel votes stop it for good.",
    usage: "--proposal ID",
    flags: PROPOSAL_FLAG,
    example: "--proposal 1 --identity alice",
    async run(s) {
      const proposal_id = s.proposal();
      const { treasury, member } = await s.open(true);
      const { hash } = await send(await treasury.cancel({ member, proposal_id }));
      s.out(`Recorded your vote to cancel proposal ${proposal_id}.`);
      s.sent(hash);
      await s.next();
    },
  },

  execute: {
    about: "Carry out an approved proposal once its delay is over. Anyone can do this, member or not.",
    usage: "--proposal ID",
    flags: PROPOSAL_FLAG,
    example: "--proposal 1 --identity alice",
    async run(s) {
      const proposal_id = s.proposal();
      const { treasury } = await s.open(true);
      const { hash } = await send(await treasury.execute({ proposal_id }));
      s.out(`Executed proposal ${proposal_id}.`);
      s.sent(hash);
      await s.next();
    },
  },

  status: {
    about: "Show the treasury, its open proposals and its recent history, or one proposal in full. Needs no identity.",
    usage: "[--proposal ID]",
    flags: { proposal: "ID        Show this proposal in full, with each member's votes" },
    example: "--proposal 1",
    async run(s) {
      if (s.values.proposal === undefined) return treasuryStatus(s);
      s.proposal();
      return proposalStatus(s);
    },
  },
};

/** One run of the CLI. Keeps what an error message needs: the treasury, the proposal and what was signed. */
class Session {
  treasury?: LihimTreasury;
  member?: string;
  unit = "tokens";
  id?: bigint;
  /** Hash of the transaction last signed. From then on it may land, even if the next step fails. */
  signed?: string;

  constructor(
    readonly command: string,
    readonly values: Record<string, unknown>,
    readonly deps: Deps,
  ) {}

  out(line: string) {
    this.deps.out(line);
  }

  flag(name: string): string {
    const value = this.values[name];
    if (!value) throw new UsageError(`--${name} is missing`);
    return value as string;
  }

  proposal(): bigint {
    const text = this.flag("proposal");
    if (!/^[1-9]\d*$/.test(text) || BigInt(text) >= 1n << 64n) {
      throw new UsageError(`--proposal must be a proposal's number, like 1, not "${text}"`);
    }
    return (this.id = BigInt(text));
  }

  /** Check the network and, to send, load the signer. Nothing is signed before this passes. */
  async connect(signing: boolean) {
    const rpcUrl = (this.values["rpc-url"] as string) || this.deps.env.STELLAR_RPC_URL || TESTNET.rpcUrl;
    if (!URL.canParse(rpcUrl) || !rpcUrl.startsWith("https://")) throw new UsageError("the RPC URL must start with https://");
    const keypair = signing ? await loadKeypair(this.values.identity as string | undefined, this.deps.env) : undefined;

    const server = this.deps.server(rpcUrl);
    const { passphrase } = await server.getNetwork().catch((error) => {
      // Only the host: the rest of the URL may hold an API key.
      throw new Error(`The RPC at ${new URL(rpcUrl).host} did not answer: ${firstLine(error)}`);
    });
    if (passphrase !== TESTNET.networkPassphrase) {
      throw new Error(`This CLI works on Stellar Testnet only, and the RPC at ${new URL(rpcUrl).host} serves "${passphrase}". Nothing was signed.`);
    }

    const options = { rpcUrl, server, networkPassphrase: passphrase };
    if (!keypair) return { server, options };
    this.member = keypair.publicKey();
    const { signTransaction } = basicNodeSigner(keypair, passphrase);
    return {
      server,
      options: {
        ...options,
        publicKey: this.member,
        signTransaction: async (xdr: string) => {
          this.signed = toHex(TransactionBuilder.fromXDR(xdr, passphrase).hash());
          return signTransaction(xdr);
        },
      },
    };
  }

  async open(signing: boolean) {
    const contractId = (this.values.treasury as string) || this.deps.env.LIHIM_TREASURY;
    if (!contractId) throw new UsageError("say which treasury: give --treasury C.. or set LIHIM_TREASURY");
    contract(contractId, "the treasury");
    const { options } = await this.connect(signing);
    const treasury = new LihimTreasury({ ...options, contractId });
    try {
      const { token } = resultOf(await treasury.config());
      if (token === NATIVE_TOKEN) this.unit = "XLM";
    } catch (error) {
      if (!(error instanceof AssembledTransaction.Errors.SimulationFailed)) throw error;
      throw new Error(`There is no LihimTreasury at ${contractId} on Testnet.`);
    }
    this.treasury = treasury;
    return { treasury, member: this.member!, unit: this.unit };
  }

  sent(hash: string) {
    this.signed = undefined;
    this.out(`Transaction: ${hash}\n  ${EXPLORER}/tx/${hash}`);
  }

  async readProposal(): Promise<ProposalState> {
    const [proposal, members] = await Promise.all([
      this.treasury!.getProposalStatus(this.id!),
      this.treasury!.members().then(resultOf),
    ]);
    return withQuorum(proposal, members.length);
  }

  /** What happens next, after a transaction that landed. A failed read here must not look like a failed command. */
  async next() {
    const proposal = await this.readProposal().catch(() => undefined);
    this.out(`\n${proposal ? whatNext(proposal) : `Next: check \`lihim-treasury status --proposal ${this.id}\`.`}`);
  }
}

/** If the members have since become fewer than the cancel quorum, the contract needs only all of them. */
function withQuorum(proposal: ProposalState, memberCount: number): ProposalState {
  return { ...proposal, cancel_quorum: Math.min(proposal.cancel_quorum, memberCount) };
}

function whatNext(p: ProposalState): string {
  const run = (command: string) => `\`lihim-treasury ${command} --proposal ${p.id}`;
  const tally = `${p.approvals} of ${p.threshold} approvals needed`;
  switch (p.phase) {
    case "Voting":
      return (
        `Voting is open until ${formatTime(p.voting_ends)}. Members vote with ${run("commit")} --approve\` or \`--reject\`.\n` +
        `Reveals open then, and close ${formatTime(p.reveal_ends)}. A vote not revealed by then counts as an abstention.`
      );
    case "Revealing":
      return (
        `Members who committed must now reveal with ${run("reveal")}\`, before ${formatTime(p.reveal_ends)}.\n` +
        `A vote not revealed by then counts as an abstention. So far: ${tally}.`
      );
    case "Approved":
      return (
        `It is approved and can be executed from ${formatTime(p.executable_from!)}.\n` +
        `Until then members can stop it with ${run("cancel")}\` (${p.cancels} of ${p.cancel_quorum} cancel votes needed).`
      );
    case "Executable":
      return `Anyone can carry it out with ${run("execute")}\` until it expires, ${formatTime(p.expires_at!)}.`;
    case "Expired":
      return `It was not executed before it expired, ${formatTime(p.expires_at!)}. Propose it again if it is still wanted.`;
    case "Rejected":
      return `It is rejected: ${tally}. That is final; votes revealed before ${formatTime(p.reveal_ends)} only go on the record.`;
    case "Executed":
      return p.kind.tag === "Payment" ? "It is paid. Nothing more will happen." : "Its settings were applied.";
    case "Cancelled":
      return "The members cancelled it, so it can never be executed.";
  }
}

function describeProposal(p: ProposalState, unit: string): string {
  if (p.kind.tag === "ConfigChange") return "change the treasury's settings";
  const [{ amount, recipient }] = p.kind.values;
  return `pay ${formatAmount(amount)} ${unit} to ${recipient}`;
}

/** The settings a proposal carries, marked where they differ from the ones in force. */
function settingsChange(p: ProposalState, config: Config, members: string[], unit: string) {
  if (p.kind.tag !== "ConfigChange") return undefined;
  const [change] = p.kind.values;
  const now = describeSettings(config, members.length, unit);
  return {
    settings: describeSettings(change.config, change.members.length, unit).map(([label, value], i) => {
      const changed = value !== now[i]![1];
      return { changed, line: row(label, changed ? `${value} (now ${now[i]![1]})` : value) };
    }),
    members: [
      ...change.members.map((m) => ({ changed: !members.includes(m), line: `${m}${members.includes(m) ? "" : " (added)"}` })),
      ...members.filter((m) => !change.members.includes(m)).map((m) => ({ changed: true, line: `${m} (removed)` })),
    ],
  };
}

const row = (label: string, value: string) => `${`${label}:`.padEnd(19)}${value}`;
const indent = (text: string) => text.replaceAll(/^/gm, "    ");

async function treasuryStatus(s: Session) {
  const { treasury, unit } = await s.open(false);
  const { contractId, config, members, balance, spending, proposalCount } = await treasury.getTreasuryStatus();
  s.out(`Treasury ${contractId} (Testnet)\n  ${EXPLORER}/contract/${contractId}\n`);
  s.out(row("Balance", `${formatAmount(balance)} ${unit}`));
  if (unit !== "XLM") s.out(row("Token", config.token));
  for (const [label, value] of describeSettings(config, members.length, unit)) s.out(row(label, value));
  s.out(row("This period", `${formatAmount(spending.paid)} ${unit} paid, ${formatAmount(spending.remaining)} ${unit} left`));
  s.out(row("Period ends", formatTime(spending.period_end)));
  s.out(`\nMembers (${members.length})`);
  for (const member of members) s.out(`  ${member}`);

  const ids: bigint[] = [];
  for (let id = proposalCount; id > 0n && id > proposalCount - NEWEST; id--) ids.push(id);
  const reads = await Promise.allSettled(ids.map((id) => treasury.getProposalStatus(id)));
  s.out("\nOpen proposals");
  let open = 0;
  reads.forEach((read, i) => {
    if (read.status === "rejected") return s.out(`  #${ids[i]}  could not be read: ${firstLine(read.reason)}`);
    const p = withQuorum(read.value, members.length);
    if (!OPEN_PHASES.includes(p.phase)) return;
    open++;
    s.out(`  #${p.id}  ${p.phase}: ${describeProposal(p, unit)}`);
    const change = settingsChange(p, config, members, unit);
    for (const { changed, line } of [...(change?.settings ?? []), ...(change?.members ?? [])]) if (changed) s.out(indent(line));
    s.out(indent(`${p.commits} of ${members.length} members committed. ${whatNext(p)}`));
  });
  if (!open) s.out("  none");
  if (proposalCount > NEWEST) s.out(`  Only the newest ${NEWEST} of ${proposalCount} proposals were checked. See an older one with --proposal ID.`);
  await recentHistory(s);
}

async function proposalStatus(s: Session) {
  const { treasury, unit } = await s.open(false);
  const [p, config, members] = await Promise.all([
    s.readProposal(),
    treasury.config().then(resultOf),
    treasury.members().then(resultOf),
  ]);
  const { contractId } = treasury.options;
  s.out(`Proposal ${p.id}: ${describeProposal(p, unit)}`);
  s.out(`Treasury ${contractId} (Testnet)\n  ${EXPLORER}/contract/${contractId}\n`);
  s.out(row("Status", p.phase));
  s.out(whatNext(p));
  s.out("");
  s.out(row("Proposed by", p.proposer));
  s.out(row("Memo hash", toHex(p.memo_hash)));
  s.out(row("Created", formatTime(p.created_at)));
  s.out(row("Voting closes", formatTime(p.voting_ends)));
  s.out(row("Reveals close", formatTime(p.reveal_ends)));
  if (p.executable_from && p.expires_at) {
    s.out(row("Approved", formatTime(p.approved_at)));
    s.out(row("Delay ends", formatTime(p.executable_from)));
    s.out(row("Expires", formatTime(p.expires_at)));
  }
  s.out(row("Approvals", `${p.approvals} of ${p.threshold} needed`));
  s.out(row("Rejections", String(p.rejections)));
  s.out(row("Cancel votes", `${p.cancels} of ${p.cancel_quorum} needed`));

  const change = settingsChange(p, config, members, unit);
  if (change) {
    s.out(`\nSettings it ${p.phase === "Executed" ? "put" : "would put"} in force`);
    for (const { line } of change.settings) s.out(`  ${line}`);
    s.out("  Members:");
    for (const { line } of change.members) s.out(indent(line));
  }

  const votes = await Promise.all(
    members.map(async (member) => {
      const key = { proposal_id: p.id, member };
      const [vote, cancelled] = await Promise.all([treasury.vote(key).then(resultOf), treasury.cancel_vote(key).then(resultOf)]);
      const state = !vote ? "none" : vote.tag === "Committed" ? "sealed" : vote.values[0] ? "approved" : "rejected";
      return { member, state, cancelled };
    }),
  );
  s.out(`\nVotes (${p.commits} committed)`);
  for (const { member, state, cancelled } of votes) s.out(`  ${member}  ${state}${cancelled ? ", voted to cancel" : ""}`);
  const former = p.commits - votes.filter(({ state }) => state !== "none").length;
  if (former > 0) s.out(`  ${former} more from members who have since left the treasury`);
  await recentHistory(s, p.id);
}

async function recentHistory(s: Session, proposalId?: bigint) {
  const shown = 10;
  s.out(`\nRecent history${proposalId === undefined ? "" : ` of proposal ${proposalId}`}`);
  try {
    const events: TreasuryEvent[] = [];
    let cursor: string | undefined;
    let kept: bigint;
    do {
      const page = await s.treasury!.getHistory({ limit: 10_000, cursor });
      events.push(...page.events.filter((e) => proposalId === undefined || ("id" in e && e.id === proposalId)));
      cursor = page.cursor;
      kept = BigInt(page.latestLedger - page.oldestLedger) * 5n; // a ledger closes about every 5 seconds
    } while (cursor);
    for (const event of events.slice(-shown)) {
      s.out(`  ${formatTime(BigInt(Date.parse(event.at) / 1000))}  ${describeEvent(event, s.unit)}\n      ${event.txHash}`);
    }
    if (events.length > shown) s.out(`  These are the last ${shown} of ${events.length} events.`);
    if (!events.length) s.out("  none");
    s.out(`  The RPC keeps events for about ${formatDuration(kept, 2)} only, so older ones are not shown here.`);
  } catch (error) {
    s.out(`  could not be read: ${firstLine(error)}. Everything above comes from the contract itself and is complete.`);
  }
}

function contract(text: string, what: string): string {
  if (!StrKey.isValidContract(text)) throw new UsageError(`${what} must be a contract address (C..), not "${text}"`);
  return text;
}

function address(text: string, what: string): string {
  if (!StrKey.isValidEd25519PublicKey(text) && !StrKey.isValidContract(text)) {
    throw new UsageError(`${what} needs a valid address (G.. or C..), not "${text}"`);
  }
  return text;
}

function count(text: string, what: string, members: number): number {
  const value = /^\d{1,2}$/.test(text) ? Number(text) : 0;
  if (value < 1 || value > members) throw new UsageError(`${what} must be a number from 1 to ${members}, the number of members`);
  return value;
}

/** No message here repeats the identity or the secret: one may have been typed in place of the other. */
async function loadKeypair(identity: string | undefined, env: NodeJS.ProcessEnv): Promise<Keypair> {
  if (identity === undefined) {
    if (!env.LIHIM_SECRET) throw new UsageError("say who signs: give --identity NAME (a Stellar CLI identity) or set LIHIM_SECRET");
    if (!StrKey.isValidEd25519SecretSeed(env.LIHIM_SECRET)) throw new UsageError("LIHIM_SECRET is not a valid Stellar secret key (S..)");
    return Keypair.fromSecret(env.LIHIM_SECRET);
  }
  if (/^S[A-Z2-7]{55}$/i.test(identity)) {
    throw new UsageError(
      "--identity takes the name of a Stellar CLI identity, not a secret key. That key is now in your shell history: stop using it",
    );
  }
  if (!/^\w[\w-]*$/.test(identity)) throw new UsageError("--identity must be the name of a Stellar CLI identity: letters, digits, - and _");
  const { stdout } = await promisify(execFile)("stellar", ["keys", "secret", identity], { env }).catch((error) => {
    if (error.code === "ENOENT") throw new Error("--identity needs the Stellar CLI (`stellar`), which is not installed or not on your PATH.");
    throw new Error("The Stellar CLI gave no secret key for that --identity. `stellar keys ls` lists the names; one kept in the system's secure store cannot be used here.");
  });
  const secret = stdout.trim();
  if (!StrKey.isValidEd25519SecretSeed(secret)) throw new Error("The Stellar CLI gave no valid secret key for that --identity.");
  return Keypair.fromSecret(secret);
}

/** The SDK sometimes throws plain objects, and appends event logs to its messages. */
function firstLine(error: unknown): string {
  return String((error as { message?: string })?.message ?? error).split("\n")[0]!;
}

/** Contract errors in plain words. `whatNext` adds the proposal's state. */
const REFUSALS: Record<number, (id?: bigint) => string> = {
  300: () => "A treasury needs 2 to 20 members.",
  301: () => "The member list has the same address twice.",
  302: () => "The threshold must be between 1 and the number of members.",
  303: () => "The cancel quorum must be between 1 and the number of members.",
  304: () => "The spending cap must be more than zero.",
  305: () => "Every duration must be between 1 second and 365 days.",
  307: () => "The amount must be more than zero.",
  308: (id) => `There is no proposal ${id} in this treasury. See \`lihim-treasury status\`.`,
  309: (id) => `Proposal ${id} cannot be executed.`,
  310: (id) => `You have already committed a vote on proposal ${id}, and it cannot be changed.`,
  311: (id) => `Voting on proposal ${id} is closed.`,
  312: (id) => `Votes on proposal ${id} cannot be revealed yet.`,
  313: (id) => `Reveals for proposal ${id} are closed, so a vote that was not revealed counts as an abstention.`,
  314: (id) => `You have not committed a vote on proposal ${id}, so there is nothing to reveal.`,
  315: (id) => `You have already revealed your vote on proposal ${id}.`,
  316: (id) => `The saved vote does not match your sealed vote on proposal ${id}.`,
  317: (id) => `Proposal ${id} is still in its execution delay.`,
  319: (id) => `Proposal ${id} cannot be executed.`,
  320: (id) => `Proposal ${id} cannot be executed.`,
  321: (id) => `Proposal ${id} cannot be cancelled now: that is only possible during its execution delay.`,
  322: (id) => `You have already voted to cancel proposal ${id}.`,
  323: () => "The treasury's token cannot be changed.",
};

/** Refusals by the token's own contract, which are not LihimTreasury errors. */
function tokenRefusal(code: number, command: string): string {
  if (code === 10 && command === "execute") return "The treasury does not hold enough to pay this. Deposit more, then execute it again.";
  if (code === 10) return "Your account does not hold enough for this deposit. It must also keep its minimum XLM balance.";
  if (code === 13) return "The receiving or paying account has no trustline for the treasury's token.";
  if (code === 14) return "The recipient's account does not exist yet, and this amount is too small to open it. Fund that account, then execute again.";
  return `The token's contract refused the transfer (error ${code}).`;
}

async function explain(error: unknown, s: Session): Promise<string> {
  if (error instanceof TreasuryError) {
    if (error.code === 306) return `${s.member} is not a member of this treasury. Sign as a member; \`lihim-treasury status\` lists them.`;
    if (error.code === 318) return overCap(s).catch(() => "This payment is over what the spending cap leaves in this period.");
    const refusal = REFUSALS[error.code]?.(s.id) ?? error.message;
    if (error.code <= 308 || !s.id) return refusal;
    // The refusal already happened; the state only explains it.
    return s.readProposal().then(
      (p) => `${refusal} ${whatNext(p)}`,
      (failed) => (failed instanceof TreasuryError && failed.code === 308 ? REFUSALS[308]!(s.id) : refusal),
    );
  }
  const message = firstLine(error);
  // DUPLICATE means the network already has this transaction, so it may land.
  if (error instanceof SentTransaction.Errors.SendFailed && !error.message.includes('"DUPLICATE"')) {
    const reason = /\btx_\w+/.exec(error.message)?.[0];
    return `The network did not accept the transaction${reason ? ` (${reason})` : ""}, so nothing changed. Try again.`;
  }
  if (/^transaction \S+ failed on-chain/.test(message)) {
    return `The transaction failed on-chain, so nothing changed except its fee. Check \`lihim-treasury status\` and try again.\n  ${EXPLORER}/tx/${s.signed}`;
  }
  if (s.signed) {
    return (
      `The transaction was signed, but the network has not confirmed it, so it may still land. ` +
      `Check \`lihim-treasury status\` and the link before you try again.` +
      `${s.command === "commit" ? " Your sealed vote is saved, so you can reveal it if it landed." : ""}\n  ${EXPLORER}/tx/${s.signed}`
    );
  }
  const tokenError = /Error\(Contract, #(\d+)\)/.exec(message)?.[1];
  if (tokenError) return tokenRefusal(Number(tokenError), s.command);
  const missing = /^Account not found: (\w+)/.exec(message)?.[1];
  if (missing) return `The account ${missing} does not exist on Testnet yet. Fund it with test XLM: https://friendbot.stellar.org/?addr=${missing}`;
  if (/obtain contract wasm/.test(message)) return "That contract code is not on Testnet. Check --wasm-hash.";
  return message;
}

async function overCap(s: Session): Promise<string> {
  const [p, { remaining, period_end }, { spend_cap }] = await Promise.all([
    s.readProposal(),
    s.treasury!.spending().then(resultOf),
    s.treasury!.config().then(resultOf),
  ]);
  const amount = p.kind.tag === "Payment" ? p.kind.values[0].amount : 0n;
  const units = (value: bigint) => `${formatAmount(value)} ${s.unit}`;
  const over = `Proposal ${p.id} pays ${units(amount)}, but the spending cap leaves ${units(remaining)} in this period.`;
  if (amount > spend_cap) return `${over} It is more than the whole cap of ${units(spend_cap)}, so it can only be paid if the members raise the cap.`;
  if (p.expires_at! <= period_end) return `${over} It expires before the next period starts, so propose it again.`;
  return `${over} Execute it again after ${formatTime(period_end)}, when the next period starts.`;
}

const SHARED_HELP = `Addresses, amounts and times
  AMOUNT is in token units, like 12.5. TIME is a whole number with s, m, h or d, like 90m or 7d.

Signing
  --identity NAME reads a secret key from the Stellar CLI. Or set LIHIM_SECRET to the key itself.
  There is no flag for a secret key, because it would stay in your shell history.
  New here? Make a funded Testnet identity, then show its address:
    stellar keys generate NAME --network testnet --fund
    stellar keys address NAME
  A member that is a contract account (C..) cannot sign here. It uses the @lihim/treasury SDK with its wallet.

Stellar Testnet only, with test tokens. This software is not audited.`;

function mainHelp(): string {
  const list = Object.entries(COMMANDS).map(([name, { about }]) => `  ${name.padEnd(9)}${about}`);
  return `lihim-treasury: shared group funds on Stellar, with sealed approvals

Usage: lihim-treasury COMMAND [options]

${list.join("\n")}

See \`lihim-treasury COMMAND --help\` for the options and an example of each.

${SHARED_HELP}`;
}

function sharedFlags(name: string): Record<string, string> {
  return {
    ...(name !== "create" && { treasury: "C..       The treasury. Default: LIHIM_TREASURY" }),
    ...(name !== "status" && { identity: "NAME      The Stellar CLI identity that signs. Default: the key in LIHIM_SECRET" }),
    "rpc-url": "URL        Testnet RPC. Default: STELLAR_RPC_URL, or the public one",
  };
}

function commandHelp(name: string, { about, usage, flags, example }: Command): string {
  const rows = Object.entries({ ...flags, ...sharedFlags(name) }).map(([flag, text]) => `  --${flag} ${text}`);
  return `${about}

Usage: lihim-treasury ${name} ${usage}

Options
${rows.join("\n")}

Example
  lihim-treasury ${name} ${example}

${SHARED_HELP}`;
}

function parseFlags(name: string, command: Command, args: string[]): Record<string, unknown> {
  const options: Record<string, { type: "string" | "boolean"; short?: string }> = { help: { type: "boolean", short: "h" } };
  for (const flag of Object.keys({ ...command.flags, ...sharedFlags(name) })) {
    options[flag] = { type: flag === "approve" || flag === "reject" ? "boolean" : "string" };
  }
  try {
    return parseArgs({ args, options, strict: true, allowPositionals: false }).values;
  } catch (error) {
    throw new UsageError(firstLine(error));
  }
}

/** Run one command and return the exit code: 0, 1 if it failed, 2 if the command line is wrong. */
export async function main(argv: string[], deps: Deps): Promise<number> {
  // A secret key typed in the wrong place must not come back in a message.
  const redact = (text: string) => text.replaceAll(/S[A-Z2-7]{55}/g, "<secret>");
  const out = (line: string) => deps.out(redact(line));
  const err = (line: string) => deps.err(redact(line));
  const [name = "", ...args] = argv;
  const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined;
  let session: Session | undefined;
  try {
    if (argv.some((arg) => arg.startsWith("--secret"))) {
      throw new UsageError("there is no --secret flag: a key typed there stays in your shell history, so stop using it. Use --identity or LIHIM_SECRET");
    }
    if (["--help", "-h", "help"].includes(name)) {
      out(mainHelp());
      return 0;
    }
    if (!command) throw new UsageError(name ? `there is no command "${name}"` : "give a command");
    const values = parseFlags(name, command, args);
    if (values.help) {
      out(commandHelp(name, command));
      return 0;
    }
    session = new Session(name, values, { ...deps, out, err });
    await command.run(session);
    return 0;
  } catch (error) {
    if (error instanceof UsageError) {
      err(`Error: ${error.message}.\nSee \`lihim-treasury ${command ? `${name} ` : ""}--help\`.`);
      return 2;
    }
    err(`Error: ${session ? await explain(error, session) : firstLine(error)}`);
    return 1;
  }
}

// True only when run as a program: npm starts it through a link.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2), {
    env: process.env,
    out: (line) => console.log(line),
    err: (line) => console.error(line),
    server: (rpcUrl) => new rpc.Server(rpcUrl),
    store: new FileVoteStore(),
  });
}

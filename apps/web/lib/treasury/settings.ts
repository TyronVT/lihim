import { NATIVE_TOKEN, formatAmount, type Config, type ConfigChange } from "@lihim/treasury";
import { StrKey } from "@stellar/stellar-sdk";
import { treasuryCopy } from "./copy";
import { amountError, readAmount } from "./payment";

export const MIN_MEMBERS = 2;
export const MAX_MEMBERS = 20;

/** Seconds in each unit, the largest first. */
const UNITS = { d: 86_400n, h: 3_600n, m: 60n, s: 1n } as const;
const MAX_DURATION = 365n * UNITS.d;

export type DurationUnit = keyof typeof UNITS;
export interface DurationInput {
  count: string;
  unit: DurationUnit;
}

export const DURATION_KEYS = ["spend_period", "voting_window", "reveal_window", "execution_delay", "expiry"] as const;
export type DurationKey = (typeof DURATION_KEYS)[number];

/** The settings as a person types them. Each field has the name of the contract's setting. */
export interface SettingsInput extends Record<DurationKey, DurationInput> {
  members: string[];
  threshold: string;
  cancel_quorum: string;
  token: string;
  spend_cap: string;
}

/** A message for each wrong field, in the order of the form. */
export type SettingsErrors = Partial<Record<keyof Config | `member-${number}`, string>>;

export const NEW_TREASURY: SettingsInput = {
  members: ["", "", ""],
  threshold: "",
  cancel_quorum: "",
  token: NATIVE_TOKEN,
  spend_cap: "",
  spend_period: { count: "7", unit: "d" },
  voting_window: { count: "1", unit: "d" },
  reveal_window: { count: "1", unit: "d" },
  execution_delay: { count: "1", unit: "d" },
  expiry: { count: "7", unit: "d" },
};

/** The settings of a treasury, ready to edit. */
export function toInput({ members, config }: ConfigChange): SettingsInput {
  const duration = (seconds: bigint): DurationInput => {
    const [unit, size] = (Object.entries(UNITS) as [DurationUnit, bigint][]).find(([, size]) => seconds % size === 0n)!;
    return { count: String(seconds / size), unit };
  };
  return {
    members,
    threshold: String(config.threshold),
    cancel_quorum: String(config.cancel_quorum),
    token: config.token,
    spend_cap: formatAmount(config.spend_cap),
    spend_period: duration(config.spend_period),
    voting_window: duration(config.voting_window),
    reveal_window: duration(config.reveal_window),
    execution_delay: duration(config.execution_delay),
    expiry: duration(config.expiry),
  };
}

/** Empty rows do not count as members. */
export const memberCount = (input: SettingsInput): number => input.members.filter((m) => m.trim()).length;

/** How many members there will be: the filled rows, or all rows until two are filled. */
export const plannedMembers = (input: SettingsInput): number => {
  const filled = memberCount(input);
  return filled >= MIN_MEMBERS ? filled : Math.max(input.members.length, MIN_MEMBERS);
};

/** The two vote counts as the form shows them: more than half of the members until someone sets one, and never more than all. */
export function withCounts(input: SettingsInput): SettingsInput {
  const members = plannedMembers(input);
  const count = (text: string) => String(text ? Math.min(Number(text), members) : Math.floor(members / 2) + 1);
  return { ...input, threshold: count(input.threshold), cancel_quorum: count(input.cancel_quorum) };
}

/** Checks what was typed with the rules of the contract's `check_config`. Does not look at the network. */
export function parseSettings(
  input: SettingsInput,
): { settings: ConfigChange; errors: null } | { settings: null; errors: SettingsErrors } {
  const { settings, errors } = checkSettings(input);
  return Object.keys(errors).length ? { settings: null, errors } : { settings, errors: null };
}

/** The settings as far as they can be read, and what is wrong. A wrong one has no useful value. */
export function checkSettings(input: SettingsInput): { settings: ConfigChange; errors: SettingsErrors } {
  const t = treasuryCopy.settings;
  const refused = treasuryCopy.errors.contract;
  const errors: SettingsErrors = {};

  const members: string[] = [];
  input.members.forEach((text, i) => {
    const member = text.trim();
    if (!member) {
      // One message, on the first empty row.
      if (memberCount(input) < MIN_MEMBERS && !input.members.slice(0, i).some((m) => !m.trim())) errors[`member-${i}`] = t.memberMissing;
      return;
    }
    if (!StrKey.isValidEd25519PublicKey(member) && !StrKey.isValidContract(member)) errors[`member-${i}`] = t.invalidMember;
    else if (members.includes(member)) errors[`member-${i}`] = refused[301];
    else if (members.length >= MAX_MEMBERS) errors[`member-${i}`] = refused[300];
    members.push(member);
  });
  // No empty row is left to carry the message.
  if (members.length < MIN_MEMBERS && members.length === input.members.length) errors["member-0"] ??= refused[300];

  const quorum = (key: "threshold" | "cancel_quorum"): number => {
    const text = input[key].trim();
    const count = /^\d+$/.test(text) ? Number(text) : 0;
    const max = plannedMembers(input); // with fewer than two members, the message is at the members
    if (count < 1 || count > max) errors[key] = t.invalidQuorum(max);
    return count;
  };
  const duration = (key: DurationKey): bigint => {
    const text = input[key].count.trim();
    if (!/^\d+$/.test(text)) {
      errors[key] = t.invalidTime;
      return 0n;
    }
    const seconds = BigInt(text) * UNITS[input[key].unit];
    if (seconds < 1n || seconds > MAX_DURATION) errors[key] = refused[305];
    return seconds;
  };
  const amount = (): bigint => {
    const cap = readAmount(input.spend_cap);
    if (cap === null) errors.spend_cap = amountError(input.spend_cap);
    return cap ?? 0n;
  };
  const token = (): string => {
    const id = input.token.trim();
    if (!StrKey.isValidContract(id)) errors.token = t.invalidToken;
    return id;
  };

  // The order of the form, so that the first error is the first wrong field on the screen.
  const config: Config = {
    threshold: quorum("threshold"),
    cancel_quorum: quorum("cancel_quorum"),
    token: token(),
    spend_cap: amount(),
    spend_period: duration("spend_period"),
    voting_window: duration("voting_window"),
    reveal_window: duration("reveal_window"),
    execution_delay: duration("execution_delay"),
    expiry: duration("expiry"),
  };
  return { settings: { members, config }, errors };
}

export type SettingsWarning = keyof typeof treasuryCopy.settings.warnings;

/** Settings that the contract accepts, but that can surprise the group. `address` is the connected account. */
export function settingsWarnings({ members, config }: ConfigChange, address: string | null): SettingsWarning[] {
  const warnings: SettingsWarning[] = [];
  if (address && !members.includes(address)) warnings.push("notMember");
  if (config.threshold === members.length) warnings.push("allMustApprove");
  if (members.some((member) => member.startsWith("C"))) warnings.push("contractMember");
  return warnings;
}

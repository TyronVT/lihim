import { Asset, Networks } from "@stellar/stellar-sdk";
import type { Config } from "./contract.js";
import type { TreasuryEvent } from "./history.js";

/** The command line itself is wrong: exit code 2, and nothing was sent. */
export class UsageError extends Error {}

export const NATIVE_TOKEN = Asset.native().contractId(Networks.TESTNET);

const I128_MAX = (1n << 127n) - 1n;

/** A decimal amount in token units, as the contract counts it. A Stellar Asset Contract always has 7 decimals. */
export function parseAmount(text: string, flag = "--amount"): bigint {
  const [, whole, fraction = ""] = /^(\d+)(?:\.(\d{1,7}))?$/.exec(text) ?? [];
  if (!whole) throw new UsageError(`${flag} must be a plain number with at most 7 decimals, like 12.5, not "${text}"`);
  const amount = BigInt(whole + fraction.padEnd(7, "0"));
  if (amount === 0n) throw new UsageError(`${flag} must be more than zero`);
  if (amount > I128_MAX) throw new UsageError(`${flag} is too large`);
  return amount;
}

export function formatAmount(amount: bigint): string {
  const digits = String(amount).padStart(8, "0");
  return `${digits.slice(0, -7)}.${digits.slice(-7)}`.replace(/\.?0+$/, "");
}

const UNITS = { d: 86_400n, h: 3_600n, m: 60n, s: 1n };

/** A whole number of seconds, minutes, hours or days, in seconds. The contract allows up to a year. */
export function parseDuration(text: string, flag: string): bigint {
  const [, count, unit] = /^(\d+)([smhd])$/.exec(text) ?? [];
  if (!count) throw new UsageError(`${flag} must be a whole number with a unit (s, m, h or d), like 90m or 7d, not "${text}"`);
  const seconds = BigInt(count) * UNITS[unit as keyof typeof UNITS];
  if (seconds < 1n || seconds > 365n * UNITS.d) throw new UsageError(`${flag} must be between 1s and 365d`);
  return seconds;
}

/** Exact, like "2d 3h 4m", or cut to the largest `units`. */
export function formatDuration(seconds: bigint, units = 4): string {
  const parts: string[] = [];
  for (const [unit, size] of Object.entries(UNITS)) {
    if (seconds >= size) parts.push(`${seconds / size}${unit}`);
    seconds %= size;
  }
  return parts.slice(0, units).join(" ") || "0s";
}

/** Local time, with how long until or since then. */
export function formatTime(at: bigint): string {
  const left = at - BigInt(Math.floor(Date.now() / 1000));
  const local = new Date(Number(at) * 1000).toLocaleString("en-GB", {
    day: "numeric", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", second: "2-digit", timeZoneName: "short",
  });
  return `${local} (${left > 0n ? `in ${formatDuration(left, 2)}` : `${formatDuration(-left, 2)} ago`})`;
}

export const toHex = (bytes: Uint8Array) => Buffer.from(bytes).toString("hex");

const short = (address: string) => `${address.slice(0, 5)}...${address.slice(-4)}`;

/** The settings as labelled text, so two sets of them can be printed and compared. */
export function describeSettings(config: Config, memberCount: number, unit: string): [label: string, value: string][] {
  return [
    ["Approvals needed", `${config.threshold} of ${memberCount} members`],
    ["Cancel quorum", `${config.cancel_quorum} of ${memberCount} members`],
    ["Spending cap", `${formatAmount(config.spend_cap)} ${unit} every ${formatDuration(config.spend_period)}`],
    ["Voting window", formatDuration(config.voting_window)],
    ["Reveal window", formatDuration(config.reveal_window)],
    ["Execution delay", formatDuration(config.execution_delay)],
    ["Expiry", `${formatDuration(config.expiry)} after the delay`],
  ];
}

export function describeEvent(event: TreasuryEvent, unit: string): string {
  switch (event.type) {
    case "deposit":
      return `${short(event.from)} deposited ${formatAmount(event.amount)} ${unit}`;
    case "proposed":
      return `#${event.id}: ${short(event.proposer)} proposed paying ${formatAmount(event.amount)} ${unit} to ${short(event.recipient)}`;
    case "proposed_config":
      return `#${event.id}: ${short(event.proposer)} proposed new settings`;
    case "committed":
      return `#${event.id}: ${short(event.member)} committed a sealed vote`;
    case "revealed":
      return `#${event.id}: ${short(event.member)} revealed: ${event.approve ? "approve" : "reject"}`;
    case "approved":
      return `#${event.id}: approved with ${event.approvals} approvals`;
    case "cancel_vote":
      return `#${event.id}: ${short(event.member)} voted to cancel`;
    case "cancelled":
      return `#${event.id}: cancelled with ${event.cancels} cancel votes`;
    case "executed":
      return `#${event.id}: paid ${formatAmount(event.amount)} ${unit} to ${short(event.recipient)}`;
    case "config_changed":
      return `#${event.id}: new settings in force`;
    case "unknown":
      return `an event this version does not know (${String(event.topics[0])})`;
  }
}

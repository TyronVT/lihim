import { formatAmount, type Config, type ProposalState } from "@lihim/treasury";
import { groupDigits, truncateMiddle } from "@/lib/format";
import { treasuryCopy } from "./copy";
import { amountText } from "./payment";
import { formatDuration } from "./time";

const { rows } = treasuryCopy.settings;

/** What a proposal does, in one line. */
export function describeProposal({ kind }: Pick<ProposalState, "kind">, tokenCode: string): string {
  const { pay, changeSettings } = treasuryCopy.home;
  if (kind.tag !== "Payment") return changeSettings;
  const { amount, recipient } = kind.values[0];
  return pay(amountText(amount, tokenCode), truncateMiddle(recipient, 4, 4));
}

/** The settings in plain words, always in the same order. The token and the members are not in it. */
export function describeSettings(
  config: Config,
  memberCount: number,
  tokenCode: string,
): { key: string; label: string; value: string }[] {
  return [
    { key: "threshold", label: rows.threshold, value: rows.ofMembers(config.threshold, memberCount) },
    { key: "cancel_quorum", label: rows.cancelQuorum, value: rows.ofMembers(config.cancel_quorum, memberCount) },
    { key: "spend_cap", label: rows.cap, value: rows.capValue(groupDigits(formatAmount(config.spend_cap)), tokenCode, formatDuration(config.spend_period)) },
    { key: "voting_window", label: rows.voting, value: formatDuration(config.voting_window) },
    { key: "reveal_window", label: rows.reveal, value: formatDuration(config.reveal_window) },
    { key: "execution_delay", label: rows.delay, value: formatDuration(config.execution_delay) },
    { key: "expiry", label: rows.expiry, value: rows.expiryValue(formatDuration(config.expiry)) },
  ];
}

import { formatAmount, parseAmount, type TreasuryStatus } from "@lihim/treasury";
import { StrKey } from "@stellar/stellar-sdk";
import { groupDigits } from "@/lib/format";
import { addressExists, canHoldToken, type Token } from "./client";
import { treasuryCopy } from "./copy";

const t = treasuryCopy.payment;

/** "1,000.5" has commas between thousands. In "1,5" and "0,500" the comma can be a decimal point, so it stays and is refused. */
const plain = (text: string) => (/^[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/.test(text.trim()) ? text.replaceAll(",", "") : text).trim();

/** The amount that a person typed, or null if the contract cannot accept it. */
export function readAmount(text: string): bigint | null {
  try {
    return parseAmount(plain(text));
  } catch {
    return null;
  }
}

/** What is wrong with an amount that `readAmount` refuses. */
export function amountError(text: string): string {
  const [, whole, fraction = ""] = /^(\d+)(?:\.(\d+))?$/.exec(plain(text)) ?? [];
  if (!text.trim()) return t.amountMissing;
  if (!whole) return t.invalidAmount;
  if (fraction.length > 7) return t.amountDecimals;
  return /[1-9]/.test(whole + fraction) ? t.amountTooLarge : t.amountZero;
}

/** "1,234.5 XLM". */
export const amountText = (amount: bigint, tokenCode: string): string => `${groupDigits(formatAmount(amount))} ${tokenCode}`;

const CENT = 100_000n;
/** An own balance, where the last digits only distract: "9,927.62 XLM". Rounded down, so it is never too much. */
export const roundDown = (amount: bigint): bigint => (amount < CENT ? amount : amount - (amount % CENT));

export interface PaymentInput {
  recipient: string;
  amount: string;
  memo: string;
}

export interface Payment {
  recipient: string;
  amount: bigint;
  /** Exactly as typed, because the members check this text against its hash. */
  memo: string;
}

/** A message for each wrong field, in the order of the form. */
export type PaymentErrors = Partial<Record<keyof PaymentInput, string>>;

/** Checks what was typed. Does not look at the network. */
export function parsePayment(
  input: PaymentInput,
  treasuryId: string,
): { payment: Payment; errors: null } | { payment: null; errors: PaymentErrors } {
  const errors: PaymentErrors = {};
  const recipient = input.recipient.trim();
  if (!recipient) errors.recipient = t.recipientMissing;
  else if (recipient === treasuryId) errors.recipient = t.ownAddress;
  else if (!StrKey.isValidEd25519PublicKey(recipient) && !StrKey.isValidContract(recipient)) {
    errors.recipient = treasuryCopy.settings.invalidMember;
  }
  const amount = readAmount(input.amount);
  if (amount === null) errors.amount = amountError(input.amount);
  if (!input.memo.trim()) errors.memo = t.memoMissing;
  if (amount === null || Object.keys(errors).length) return { payment: null, errors };
  return { payment: { recipient, amount, memo: input.memo }, errors: null };
}

export type PaymentWarning = keyof typeof t.warnings;

/** Why the treasury could not pay this amount as it is today. */
export function amountWarnings(amount: bigint, { config, balance }: Pick<TreasuryStatus, "config" | "balance">): PaymentWarning[] {
  const warnings: PaymentWarning[] = [];
  if (amount > config.spend_cap) warnings.push("overCap");
  if (amount > balance) warnings.push("overBalance");
  return warnings;
}

/** Why the recipient could not receive the payment today. Never rejects: the group can still decide to propose it. */
export async function recipientWarnings(token: Token, recipient: string): Promise<PaymentWarning[]> {
  try {
    const [exists, canHold] = await Promise.all([addressExists(recipient), canHoldToken(token.id, recipient)]);
    const warnings: PaymentWarning[] = [];
    if (!exists) warnings.push(recipient.startsWith("C") ? "noContract" : "noAccount");
    if (!canHold) warnings.push("cannotReceive");
    return warnings;
  } catch {
    return ["unchecked"];
  }
}

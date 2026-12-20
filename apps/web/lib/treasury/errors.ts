import { LostSaltError, TreasuryError } from "@lihim/treasury";
import { AssembledTransaction, SentTransaction } from "@stellar/stellar-sdk/contract";
import { treasuryCopy } from "./copy";

/** The contract ID in the link or the form does not lead to a Lihim treasury. */
export class NotTreasuryError extends Error {
  override name = "NotTreasuryError";
  constructor(readonly reason: "invalidId" | "missing" | "otherContract" | "otherToken") {
    super(`not a treasury: ${reason}`);
  }
}

/** The wallet now has another account or network than the one the app shows. Nothing was signed. */
export class WalletChangedError extends Error {
  override name = "WalletChangedError";
}

const errors = treasuryCopy.errors;

/** Libraries sometimes throw plain objects, or text with event logs after the first line. */
function textOf(error: unknown): string {
  return String((error as { message?: unknown } | null)?.message ?? error);
}

const TOKEN_ERRORS: Record<string, string> = {
  6: errors.accountMissing,
  10: errors.tokenBalance,
  13: errors.tokenTrustline,
  14: errors.tokenNoAccount,
};

export interface Explained {
  message: string;
  /** The transaction may still go through, so do not say that nothing was sent. */
  uncertain: boolean;
  /** The network has the transaction and refused it, so something was sent: its fee is paid. */
  failedOnChain?: true;
}

/**
 * A plain message for anything a treasury call can throw. Never shows the error's own text,
 * which can hold call arguments. `signed`: the wallet already signed the transaction.
 */
export function explainError(error: unknown, { signed = false } = {}): Explained {
  const sure = (message: string): Explained => ({ message, uncertain: false });
  const text = textOf(error);

  if (error instanceof TreasuryError) {
    return sure((errors.contract as Record<number, string>)[error.code] ?? errors.unknown);
  }
  if (error instanceof NotTreasuryError) return sure(treasuryCopy.load[error.reason]);
  if (error instanceof LostSaltError) return sure(errors.lostSalt);
  if (error instanceof WalletChangedError) return sure(errors.walletChanged);

  const Assembled = AssembledTransaction.Errors;
  if (error instanceof Assembled.UserRejected) return sure(errors.declined);
  if (
    error instanceof Assembled.InternalWalletError ||
    error instanceof Assembled.ExternalServiceError ||
    error instanceof Assembled.InvalidClientRequest
  ) {
    return sure(errors.wallet);
  }
  // DUPLICATE: the network already has this transaction, so it can still go through.
  if (error instanceof SentTransaction.Errors.SendFailed && !text.includes('"DUPLICATE"')) return sure(errors.notAccepted);
  if (/^transaction \S+ failed on-chain/.test(text)) return { ...sure(errors.failedOnChain), failedOnChain: true };
  if (signed) return { message: errors.uncertain, uncertain: true };

  const tokenError = /Error\(Contract, #(\d+)\)/.exec(text)?.[1];
  if (tokenError) return sure(TOKEN_ERRORS[tokenError] ?? errors.tokenOther);
  // The Stellar SDK says this for a failed connection too.
  if (/^Account not found/.test(text)) return sure(errors.accountUnread);
  if (/failed to fetch|networkerror|load failed|network error|fetch failed|timeout|status code (429|5\d\d)/i.test(text)) {
    return sure(errors.network);
  }
  return sure(errors.unknown);
}

export const errorMessage = (error: unknown): string => explainError(error).message;

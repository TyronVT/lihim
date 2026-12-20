import { TreasuryError, resultOf, type TreasuryStatus } from "@lihim/treasury";
import type { AssembledTransaction } from "@stellar/stellar-sdk/contract";
import { openTreasury } from "./client";
import { treasuryCopy } from "./copy";
import { errorMessage } from "./errors";

const NOT_EXECUTABLE = 309;
const OVER_CAP = 318;
const EXPIRED = 320;

export type PaymentIssue =
  /** No period has room for it, whatever was paid. */
  | { kind: "overWholeCap"; cap: bigint }
  | { kind: "overCap"; remaining: bigint; nextPeriod: bigint; expiresFirst: boolean }
  | { kind: "lowBalance"; balance: bigint; missing: bigint };

/** Why the contract would refuse an approved payment at `now`, from the state of the treasury. */
export function paymentIssues(
  amount: bigint,
  expiresAt: bigint,
  { config, spending, balance }: Pick<TreasuryStatus, "config" | "spending" | "balance">,
  now: bigint,
): PaymentIssue[] {
  const issues: PaymentIssue[] = [];
  if (amount > config.spend_cap) {
    issues.push({ kind: "overWholeCap", cap: config.spend_cap });
  } else if (amount > spending.remaining && now < spending.period_end) {
    // Each period starts with the whole cap, so a payment that is not over the cap fits in the next one.
    const nextPeriod = spending.period_end;
    issues.push({ kind: "overCap", remaining: spending.remaining, nextPeriod, expiresFirst: expiresAt <= nextPeriod });
  }
  if (amount > balance) issues.push({ kind: "lowBalance", balance, missing: amount - balance });
  return issues;
}

/** Only an Executable proposal is offered, and from there this refusal has one cause: it was executed. */
export const wasAlreadyExecuted = (error: unknown): boolean => error instanceof TreasuryError && error.code === NOT_EXECUTABLE;

export const isOverCap = (error: unknown): boolean => error instanceof TreasuryError && error.code === OVER_CAP;

/** The message for a failed execute. The shared messages do not know who pays, or that settings are not paid. */
export function executeErrorMessage(error: unknown, message: string, isPayment: boolean): string {
  const t = treasuryCopy.execute;
  if (isPayment) return message === treasuryCopy.errors.tokenBalance ? t.noFunds : message;
  if (!(error instanceof TreasuryError)) return message;
  if (error.code === EXPIRED) return t.changeExpired;
  // What the contract's `check_change` can answer.
  if ((error.code >= 300 && error.code <= 305) || error.code === 323) return t.changeRefused(errorMessage(error));
  return message;
}

const ledgerOf = (read: AssembledTransaction<unknown>): number =>
  (read.simulation as { latestLedger: number }).latestLedger;

/**
 * The treasury's balance once proposal `id` is executed, or null if it cannot be read. An RPC node
 * can be a ledger behind, so this asks again until the balance is not older than the execution.
 */
export async function balanceAfter(contractId: string, id: bigint): Promise<bigint | null> {
  const treasury = openTreasury(contractId);
  for (let attempt = 0; attempt < 10; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, 2_000));
    try {
      const proposal = await treasury.proposal({ proposal_id: id });
      const balance = await treasury.balance();
      if (resultOf(proposal).status.tag === "Executed" && ledgerOf(balance) >= ledgerOf(proposal)) return resultOf(balance);
    } catch {
      // A network failure: the next attempt can work.
    }
  }
  return null;
}

import { Errors, LostSaltError, TreasuryError } from "@lihim/treasury";
import { AssembledTransaction, SentTransaction } from "@stellar/stellar-sdk/contract";
import { describe, expect, it } from "vitest";
import { treasuryCopy } from "@/lib/treasury/copy";
import { NotTreasuryError, WalletChangedError, errorMessage, explainError } from "@/lib/treasury/errors";

const { errors, load } = treasuryCopy;

describe("explainError", () => {
  it("has a plain message for every contract error", () => {
    const codes = Object.keys(Errors).map(Number);
    expect(codes).toEqual(Array.from({ length: 24 }, (_, i) => 300 + i));
    for (const code of codes) {
      expect(errorMessage(new TreasuryError(code, "x"))).toBe(errors.contract[code as keyof typeof errors.contract]);
    }
  });

  it.each([
    [new TypeError("Failed to fetch"), errors.network],
    [{ message: "Request failed with status code 503" }, errors.network],
    [new Error("HostError: Error(Contract, #13)\n event log"), errors.tokenTrustline],
    [new Error("HostError: Error(Contract, #99)"), errors.tokenOther],
    [new Error("Account not found: GABC"), errors.accountUnread],
    [new AssembledTransaction.Errors.UserRejected("no"), errors.declined],
    [new WalletChangedError(), errors.walletChanged],
    [new NotTreasuryError("missing"), load.missing],
    [new LostSaltError({ proposalId: 1n, member: "G" }), errors.lostSalt],
    [new Error("secret salt 00ff"), errors.unknown],
    [null, errors.unknown],
  ])("explains %s", (error, message) => {
    expect(explainError(error)).toEqual({ message, uncertain: false });
  });

  it("does not claim that nothing happened once a signed transaction is out", () => {
    expect(explainError(new TypeError("Failed to fetch"), { signed: true })).toEqual({ message: errors.uncertain, uncertain: true });
    expect(explainError(new SentTransaction.Errors.SendFailed('{"status": "DUPLICATE"}'), { signed: true }).uncertain).toBe(true);
    expect(explainError(new SentTransaction.Errors.SendFailed('{"status": "ERROR"}'), { signed: true }).uncertain).toBe(false);
  });

  it("says that a transaction was sent when the network refused it", () => {
    const refused = new Error("transaction abc123 failed on-chain; check the treasury's status and try again");
    expect(explainError(refused, { signed: true })).toEqual({ message: errors.failedOnChain, uncertain: false, failedOnChain: true });
  });
});

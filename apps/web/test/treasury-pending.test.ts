import { Account, Keypair, Operation, TransactionBuilder, nativeToScVal } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { NETWORK } from "@/lib/treasury/client";
import { outcomeOf, pendingOf } from "@/lib/treasury/pending";

const UNTIL = 1_000_000;
const ask = (answer: object, until = UNTIL) =>
  outcomeOf({ hash: "00", until }, { getTransaction: async () => ({ oldestLedgerCloseTime: 0, latestLedgerCloseTime: 0, ...answer }) as never });

describe("outcomeOf", () => {
  it("gives what the contract returned", async () => {
    expect(await ask({ status: "SUCCESS", returnValue: nativeToScVal(7n, { type: "u64" }) })).toEqual({ status: "done", returned: 7n });
    expect(await ask({ status: "FAILED" })).toEqual({ status: "refused" });
  });

  it("says that it never went through only after its time is over", async () => {
    expect(await ask({ status: "NOT_FOUND", latestLedgerCloseTime: UNTIL })).toBeNull();
    expect(await ask({ status: "NOT_FOUND", latestLedgerCloseTime: UNTIL + 1 })).toEqual({ status: "never" });
  });

  it("does not say so when the node can have forgotten the transaction, or when there is no end time", async () => {
    const later = { status: "NOT_FOUND", oldestLedgerCloseTime: UNTIL, latestLedgerCloseTime: UNTIL * 2 };
    expect(await ask(later)).toEqual({ status: "unknown" });
    expect(await ask({ status: "NOT_FOUND", latestLedgerCloseTime: UNTIL }, 0)).toEqual({ status: "unknown" });
  });
});

it("pendingOf reads the hash and the end time from the signed transaction", () => {
  const keypair = Keypair.random();
  const tx = new TransactionBuilder(new Account(keypair.publicKey(), "1"), { fee: "100", networkPassphrase: NETWORK.networkPassphrase })
    .addOperation(Operation.bumpSequence({ bumpTo: "2" }))
    .setTimeout(300)
    .build();
  tx.sign(keypair);
  const { hash, until } = pendingOf(tx.toXdr());
  expect(hash).toBe(Buffer.from(tx.hash()).toString("hex"));
  expect(until).toBe(Number(tx.timeBounds!.maxTime));
});

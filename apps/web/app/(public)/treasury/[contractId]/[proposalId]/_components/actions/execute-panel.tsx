"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import Link from "next/link";
import { formatAmount, send } from "@lihim/treasury";
import { Button, Card, Notice } from "@/components";
import { openTreasury } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import { balanceAfter, executeErrorMessage, isOverCap, paymentIssues, wasAlreadyExecuted, type PaymentIssue } from "@/lib/treasury/execute";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { useTreasury } from "@/lib/treasury/treasury-context";
import { useTx } from "@/lib/treasury/use-tx";
import { useWallet } from "@/lib/treasury/wallet";
import { Address } from "../../../../_components/address";
import { TxNotice } from "../../../../_components/tx-notice";
import { Fact, Facts } from "../facts";
import { formatDateTime } from "../proposal-steps";
import type { ActionPanelProps } from "./types";

const t = treasuryCopy.execute;
const { proposal: page, tx: txCopy } = treasuryCopy;

export function ExecutePanel({ proposal, now, onDone }: ActionPanelProps) {
  const { contractId, status, token, reload } = useTreasury();
  const { address } = useWallet();
  const { state, run, reset } = useTx();
  const panel = useRef<HTMLDivElement>(null);
  /** Undefined while it is read, null if it cannot be read. */
  const [balance, setBalance] = useState<bigint | null>();

  const { id, kind, phase } = proposal;
  const expiresAt = proposal.expires_at ?? 0n;
  const payment = kind.tag === "Payment" ? kind.values[0] : null;
  const words = payment ? t.payment : t.change;
  const unit = (amount: bigint) => `${formatAmount(amount)} ${token.code}`;

  const failed = state.status === "failed";
  const byOther = failed && (phase === "Executed" || wasAlreadyExecuted(state.error));
  const executed = state.status === "done" || byOther;

  // The page can be open since before the delay. Payments and deposits since then change what can be paid.
  useEffect(() => reload(), [reload]);

  // A refusal by the cap is not true any more when a new period starts.
  const periodOver = now >= status.spending.period_end;
  const onNewPeriod = useEffectEvent(() => {
    if (state.status === "failed" && isOverCap(state.error)) reset();
  });
  useEffect(() => {
    if (periodOver) onNewPeriod();
  }, [periodOver]);

  useEffect(() => {
    if (!executed) return;
    let stopped = false;
    void balanceAfter(contractId, id).then((value) => {
      if (stopped) return;
      setBalance(value);
      onDone(); // the first read can reach an RPC node that is a ledger behind
    });
    return () => {
      stopped = true;
    };
  }, [executed, contractId, id, onDone]);

  const execute = async () => {
    await run(async (signer) => send(await openTreasury(contractId, signer).execute({ proposal_id: id })));
    panel.current?.focus({ preventScroll: true }); // the button that had it was disabled, and can be gone
    onDone();
  };

  const offered = !executed && phase === "Executable" && now < expiresAt;
  const issues = offered && payment ? paymentIssues(payment.amount, expiresAt, status, now) : [];

  return (
    <div ref={panel} tabIndex={-1} className="flex flex-col gap-3 outline-none">
      {offered && (
        <Card className="flex flex-col gap-4">
          <p className="text-body text-text-2">{words.explain}</p>
          {payment && (
            <Facts>
              <Fact label={t.amount}>{unit(payment.amount)}</Fact>
              <Fact label={page.recipient}>
                <Address value={payment.recipient} you={payment.recipient === address} />
              </Fact>
            </Facts>
          )}
          {payment &&
            issues.map((issue) => (
              <Issue key={issue.kind} issue={issue} amount={unit(payment.amount)} expiresAt={expiresAt} unit={unit} />
            ))}
          {/* Not disabled by an issue: the state can be old, and the contract refuses before the wallet asks. */}
          <Button
            variant={issues.length ? "secondary" : "primary"}
            onClick={() => void execute()}
            loading={state.status === "pending"}
            loadingLabel={txCopy.pendingLabel}
          >
            {payment ? page.actionLabels.execute : page.actionLabels.executeChange}
          </Button>
        </Card>
      )}
      {byOther ? (
        // An uncertain transaction can be the one that did it.
        <Notice tone="success" title={words.done}>
          {state.uncertain ? words.complete : words.byOther}
        </Notice>
      ) : (
        <TxNotice
          state={failed ? { ...state, message: executeErrorMessage(state.error, state.message, payment !== null) } : state}
          done={words.done}
        />
      )}
      {executed && (
        <Card className="flex flex-col gap-3">
          {!payment && !byOther && <p className="text-body text-text-2">{t.newSettings}</p>}
          <div role="status">
            <Facts>
              <Fact label={t.newBalance}>
                {balance === undefined ? t.readingBalance : balance === null ? t.balanceFailed : unit(balance)}
              </Fact>
            </Facts>
          </div>
        </Card>
      )}
    </div>
  );
}

function Issue({
  issue,
  amount,
  expiresAt,
  unit,
}: {
  issue: PaymentIssue;
  amount: string;
  expiresAt: bigint;
  unit: (amount: bigint) => string;
}) {
  const { contractId } = useTreasury();
  const expires = formatDateTime(expiresAt);
  switch (issue.kind) {
    case "overWholeCap":
      return (
        <Notice tone="warning" title={t.overWholeCap.title}>
          {t.overWholeCap.body(amount, unit(issue.cap))} {t.overWholeCap.then(expires)}
        </Notice>
      );
    case "overCap":
      return (
        <Notice tone="warning" title={t.overCap.title}>
          {t.overCap.body(amount, unit(issue.remaining))}{" "}
          {(issue.expiresFirst ? t.overCap.expiresFirst : t.overCap.wait)(formatDateTime(issue.nextPeriod), expires)}
        </Notice>
      );
    case "lowBalance":
      return (
        <Notice
          tone="warning"
          title={t.lowBalance.title}
          action={
            <Button asChild variant="secondary">
              <Link href={treasuryRoutes.deposit(contractId)}>{treasuryCopy.home.deposit}</Link>
            </Button>
          }
        >
          {t.lowBalance.body(amount, unit(issue.balance))} {t.lowBalance.then(unit(issue.missing), expires)}
        </Notice>
      );
  }
}

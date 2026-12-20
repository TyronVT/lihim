"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { formatAmount, send } from "@lihim/treasury";
import { Amount, Button } from "@/components";
import { Link } from "@/components/link";
import { openTreasury } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import { balanceAfter, executeErrorMessage, isOverCap, paymentIssues, wasAlreadyExecuted, type PaymentIssue } from "@/lib/treasury/execute";
import { amountText } from "@/lib/treasury/payment";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { useTreasury } from "@/lib/treasury/treasury-context";
import { useTx } from "@/lib/treasury/use-tx";
import { settingsDiff } from "@/lib/treasury/settings-diff";
import { useWallet } from "@/lib/treasury/wallet";
import { Point } from "../../../../_components/point";
import { TxConfirm } from "../../../../_components/tx-confirm";
import { TxNotice } from "../../../../_components/tx-notice";
import { Fact, Facts } from "../facts";
import { SettingsList } from "../proposal-content";
import { formatDateTime } from "../proposal-steps";
import type { ActionPanelProps } from "./types";

const t = treasuryCopy.execute;
const { proposal: page, tx: txCopy } = treasuryCopy;
const ISSUES_ID = "pay-issues";

export function ExecutePanel({ proposal, now, onDone }: ActionPanelProps) {
  const { contractId, status, token, reload } = useTreasury();
  const { id, kind, phase } = proposal;
  const tx = useTx(`execute:${contractId}:${id}`, onDone);
  const { state, run, reset } = tx;
  const panel = useRef<HTMLDivElement>(null);
  /** Undefined while it is read, null if it cannot be read. */
  const [balance, setBalance] = useState<bigint | null>();

  const [asking, setAsking] = useState(false);

  const expiresAt = proposal.expires_at ?? 0n;
  const payment = kind.tag === "Payment" ? kind.values[0] : null;
  const words = payment ? t.payment : t.change;
  const unit = (amount: bigint) => amountText(amount, token.code);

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
    const result = await run(async (signer) => send(await openTreasury(contractId, signer).execute({ proposal_id: id })));
    onDone();
    return result;
  };

  const offered = !executed && phase === "Executable" && now < expiresAt;
  const issues = offered && payment ? paymentIssues(payment.amount, expiresAt, status, now) : [];

  const neverNow = issues.some(({ kind }) => kind === "overWholeCap");
  const open = asking && offered;
  const message = failed ? executeErrorMessage(state.error, state.message, payment !== null) : undefined;
  const changed = kind.tag === "ConfigChange" ? settingsDiff(status, kind.values[0], token.code) : null;
  const points = payment && issues.map((issue) => <Issue key={issue.kind} issue={issue} amount={unit(payment.amount)} unit={unit} />);

  return (
    <div ref={panel} tabIndex={-1} className="flex flex-col gap-4 outline-none">
      {offered && (
        <>
          {points && <div id={ISSUES_ID} className="flex flex-col gap-4 empty:hidden">{points}</div>}
          {!neverNow && <p className="text-body text-text-2">{words.explain}</p>}
          {/* The other issues can pass, so they do not turn it off. The contract refuses before the wallet asks. */}
          <Button
            variant={issues.length ? "secondary" : "primary"}
            size="large"
            icon={payment ? "pay" : "check"}
            onClick={() => !neverNow && setAsking(true)}
            {...(neverNow && { "aria-disabled": true, "aria-describedby": ISSUES_ID })}
            disabled={state.status === "checking"}
            loading={state.status === "pending"}
            loadingLabel={txCopy.pendingLabel}
          >
            {payment ? page.actionLabels.execute : page.actionLabels.executeChange}
          </Button>
        </>
      )}
      <TxConfirm
        open={open}
        onOpenChange={setAsking}
        tx={tx}
        title={payment ? t.payment.confirmTitle(unit(payment.amount)) : t.change.confirmTitle}
        body={words.confirmBody}
        confirmLabel={payment ? t.payment.confirm(unit(payment.amount)) : page.actionLabels.executeChange}
        confirmIcon={payment ? "pay" : "check"}
        onConfirm={execute}
        message={message}
        onClosed={() => panel.current?.focus({ preventScroll: true })}
      >
        {payment && (
          <div className="flex flex-col gap-1">
            <p className="text-label text-text-2">{page.recipient}</p>
            <p className="rounded-sm bg-surface-raised px-3 py-2 font-mono text-mono break-all text-text-1 select-all">{payment.recipient}</p>
          </div>
        )}
        {changed && <SettingsList settings={changed.settings} members={changed.members} address={null} />}
        {points}
      </TxConfirm>
      {byOther ? (
        // An uncertain transaction can be the one that did it.
        <Point role="status" tone="success" title={words.done}>
          {state.uncertain ? words.complete : words.byOther}
        </Point>
      ) : (
        !open && <TxNotice state={failed ? { ...state, message: message! } : state} done={words.done} />
      )}
      {executed && (
        <>
          {!payment && !byOther && <p className="text-body text-text-2">{t.newSettings}</p>}
          <div role="status" className="border-t border-border">
            <Facts>
              <Fact label={t.newBalance}>
                {balance === undefined ? (
                  t.readingBalance
                ) : balance === null ? (
                  t.balanceFailed
                ) : (
                  <Amount value={formatAmount(balance)} unit={token.code} />
                )}
              </Fact>
            </Facts>
          </div>
        </>
      )}
    </div>
  );
}

function Issue({
  issue,
  amount,
  unit,
}: {
  issue: PaymentIssue;
  amount: string;
  unit: (amount: bigint) => string;
}) {
  const { contractId, status } = useTreasury();
  const { address } = useWallet();
  switch (issue.kind) {
    case "overWholeCap":
      return (
        <Point
          tone="warning"
          title={t.overWholeCap.title}
          action={
            address !== null &&
            status.members.includes(address) && (
              <Button asChild variant="secondary" icon="settingsChange" block={false} className="mt-2 self-start">
                <Link href={treasuryRoutes.proposeSettings(contractId)}>{treasuryCopy.home.proposeSettings}</Link>
              </Button>
            )
          }
        >
          {t.overWholeCap.body(amount, unit(issue.cap))} {t.overWholeCap.then}
        </Point>
      );
    case "overCap":
      return (
        <Point tone="warning" title={t.overCap.title}>
          {t.overCap.body(amount, unit(issue.remaining))}{" "}
          {(issue.expiresFirst ? t.overCap.expiresFirst : t.overCap.wait)(formatDateTime(issue.nextPeriod))}
        </Point>
      );
    case "lowBalance":
      return (
        <Point
          tone="warning"
          title={t.lowBalance.title}
          action={
            <Button asChild variant="secondary" icon="deposit" block={false} className="mt-2 self-start">
              <Link href={treasuryRoutes.deposit(contractId)}>{treasuryCopy.home.deposit}</Link>
            </Button>
          }
        >
          {t.lowBalance.body(amount, unit(issue.balance))} {t.lowBalance.then(unit(issue.missing))}
        </Point>
      );
  }
}

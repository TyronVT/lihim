"use client";

import { useState, type FormEvent } from "react";
import { formatAmount, send } from "@lihim/treasury";
import { Amount, Button, Card, Notice, Panel, notify } from "@/components";
import { useNavigate } from "@/components/link";
import { openTreasury } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import { useDraft } from "@/lib/treasury/draft";
import { memoFragment, memoHash } from "@/lib/treasury/memo";
import {
  amountText,
  amountWarnings,
  parsePayment,
  recipientWarnings,
  type Payment,
  type PaymentErrors,
  type PaymentInput,
  type PaymentWarning,
} from "@/lib/treasury/payment";
import { untilReadable } from "@/lib/treasury/proposals";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { useTreasury } from "@/lib/treasury/treasury-context";
import { useTx, type Tx } from "@/lib/treasury/use-tx";
import { useWallet } from "@/lib/treasury/wallet";
import { AddressField } from "../../../_components/address-field";
import { AmountField } from "../../../_components/amount-field";
import { focusField } from "../../../_components/focus-field";
import { FormActions } from "../../../_components/form-actions";
import { MemoField, MemoText } from "../../../_components/memo-text";
import { Point } from "../../../_components/point";
import { StaleNotice } from "../../../_components/stale-notice";
import { TreasuryScreen } from "../../../_components/treasury-screen";
import { TxNotice } from "../../../_components/tx-notice";
import { useReview } from "../../../_components/use-review";
import { WalletButton } from "../../../_components/wallet-button";

const t = treasuryCopy.payment;
const idOf = (key: keyof PaymentInput) => `payment-${key}`;
const EMPTY: PaymentInput = { recipient: "", amount: "", memo: "" };

/** Form, then review. What was typed stays until the proposal exists; then its own page opens. */
export function ProposePayment() {
  const navigate = useNavigate();
  const { contractId, status, token, reload } = useTreasury();
  const wallet = useWallet();
  const [input, setInput, clearInput] = useDraft(`payment:${contractId}`, EMPTY);
  // Also for a result that comes after a reload of this page. The memo is still in the draft.
  const open = (id: unknown) => {
    reload();
    setTimeout(reload, 5_000); // the RPC node that answers the first read can be one ledger behind
    notify.success(t.done);
    navigate(treasuryRoutes.proposal(contractId, id as bigint) + memoFragment(input.memo), { replace: true });
    clearInput();
  };
  const tx = useTx(`propose:${contractId}`, open);
  // After "done", the next page is loading: a second click must not send a second proposal.
  const busy = tx.busy || tx.state.status === "done";
  const { review, show, back, content } = useReview<{ payment: Payment; recipient: PaymentWarning[] }>(busy, tx.reset);

  const propose = async ({ recipient, amount, memo }: Payment) => {
    const sent = await tx.run(async (signer) => {
      const call = await openTreasury(contractId, signer).propose({ member: signer.address, recipient, amount, memo_hash: memoHash(memo) });
      const sent = await send(call);
      await untilReadable(contractId, sent.result);
      return sent;
    });
    if (sent) open(sent.result);
    else content.current?.focus({ preventScroll: true }); // the button that had it was disabled
  };

  const isMember = wallet.signer !== null && status.members.includes(wallet.signer.address);
  const home = { href: treasuryRoutes.home(contractId), label: treasuryCopy.proposal.back };

  return (
    <TreasuryScreen
      title={t.title}
      description={review ? undefined : t.description}
      back={review && !busy ? { href: treasuryRoutes.proposePayment(contractId), label: t.edit, onBack: back } : home}
      width="form"
      withFooter={isMember || busy}
    >
      <div ref={content} tabIndex={-1} className="flex flex-col gap-section outline-none">
        {!isMember && !busy ? (
          wallet.signer ? (
            <Notice title={treasuryCopy.home.notMemberTitle}>{t.notMember}</Notice>
          ) : (
            <Card className="flex flex-col gap-3">
              <p className="text-body text-text-2">{t.needWallet}</p>
              <WalletButton />
            </Card>
          )
        ) : review ? (
          <>
            <StaleNotice />
            <Panel
              title={t.reviewTitle}
              action={
                <Button variant="ghost" block={false} icon="edit" className="-mr-4" aria-label={t.edit} onClick={back} disabled={busy}>
                  {t.editShort}
                </Button>
              }
            >
              <dl className="flex flex-col gap-4">
                <Row label={t.amount}>
                  <Amount size="number" value={formatAmount(review.payment.amount)} unit={token.code} />
                </Row>
                <Row label={t.recipient}>
                  <span className="font-mono text-mono break-all">{review.payment.recipient}</span>
                </Row>
                <Row label={t.memo}>
                  <MemoText text={review.payment.memo} />
                </Row>
                {wallet.address && (
                  <Row label={t.proposer}>
                    <span className="font-mono text-mono break-all">{wallet.address}</span>
                  </Row>
                )}
              </dl>
            </Panel>
            <Panel title={t.beforeTitle}>
              <div className="flex flex-col gap-4">
                {[...amountWarnings(review.payment.amount, status), ...review.recipient].map((key) => (
                  <Point key={key} tone="warning" title={t.warnings[key].title}>
                    {t.warnings[key].body}
                  </Point>
                ))}
                <Point title={t.publicTitle}>{t.publicBody}</Point>
              </div>
            </Panel>
            <FormActions notice={<TxNotice state={tx.state} />}>
              <Button
                icon="send"
                onClick={() => void propose(review.payment)}
                disabled={tx.state.status === "checking"}
                loading={busy && tx.state.status !== "checking"}
                loadingLabel={treasuryCopy.tx.pendingLabel}
              >
                {t.submit}
              </Button>
            </FormActions>
          </>
        ) : (
          <PaymentForm
            value={input}
            onChange={setInput}
            tx={tx}
            onSubmit={(payment, recipient) => {
              reload(); // the warnings compare with the balance and the cap of now
              show({ payment, recipient });
            }}
          />
        )}
      </div>
    </TreasuryScreen>
  );
}

function PaymentForm({
  value,
  onChange,
  tx,
  onSubmit,
}: {
  value: PaymentInput;
  onChange: (value: PaymentInput) => void;
  /** One from before a reload can still be on its way. */
  tx: Tx;
  onSubmit: (payment: Payment, recipient: PaymentWarning[]) => void;
}) {
  const { contractId, status, token } = useTreasury();
  const [showErrors, setShowErrors] = useState(false);
  const [checking, setChecking] = useState(false);
  const errors: PaymentErrors = (showErrors && parsePayment(value, contractId).errors) || {};
  const set = (change: Partial<PaymentInput>) => onChange({ ...value, ...change });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const { payment, errors: found } = parsePayment(value, contractId);
    if (!payment) {
      setShowErrors(true);
      focusField(idOf(Object.keys(found)[0] as keyof PaymentInput));
      return;
    }
    setChecking(true);
    onSubmit(payment, await recipientWarnings(token, payment.recipient));
  };

  return (
    <form noValidate onSubmit={(event) => void submit(event)}>
      <fieldset disabled={checking || tx.busy} className="flex min-w-0 flex-col gap-5">
        <AddressField
          id={idOf("recipient")}
          label={t.recipient}
          hint={t.recipientHint}
          error={errors.recipient}
          value={value.recipient}
          onChange={(e) => set({ recipient: e.target.value })}
        />
        <AmountField
          id={idOf("amount")}
          label={t.amount}
          unit={token.code}
          hint={<span className="text-label font-normal text-text-2">{t.balance(amountText(status.balance, token.code))}</span>}
          error={errors.amount}
          value={value.amount}
          onChange={(amount) => set({ amount })}
        />
        <MemoField id={idOf("memo")} label={t.memo} hint={t.memoHint} error={errors.memo} value={value.memo} onChange={(memo) => set({ memo })} />
        <FormActions notice={<TxNotice state={tx.state} />}>
          <Button type="submit" icon="review" loading={checking} loadingLabel={t.checking}>
            {t.review}
          </Button>
        </FormActions>
      </fieldset>
    </form>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-label text-text-2">{label}</dt>
      <dd className="text-body break-words text-text-1">{children}</dd>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { formatAmount, send } from "@lihim/treasury";
import { Button, Card, Icon, Notice, Section, TextArea, TextField, notify } from "@/components";
import { openTreasury } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import { memoFragment, memoHash } from "@/lib/treasury/memo";
import {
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
import { useTx } from "@/lib/treasury/use-tx";
import { useWallet } from "@/lib/treasury/wallet";
import { StaleNotice } from "../../../_components/stale-notice";
import { TreasuryScreen } from "../../../_components/treasury-screen";
import { TxNotice } from "../../../_components/tx-notice";
import { WalletButton } from "../../../_components/wallet-button";

const t = treasuryCopy.payment;
const idOf = (key: keyof PaymentInput) => `payment-${key}`;

/** Form, then review. What was typed stays until the proposal exists; then its own page opens. */
export function ProposePayment() {
  const router = useRouter();
  const { contractId, status, token, reload } = useTreasury();
  const wallet = useWallet();
  const tx = useTx();
  const [input, setInput] = useState<PaymentInput>({ recipient: "", amount: "", memo: "" });
  const [review, setReview] = useState<{ payment: Payment; recipient: PaymentWarning[] } | null>(null);

  // Each step replaces the last one, so take the keyboard and the screen reader to it.
  const step = review ? "review" : "form";
  const shownStep = useRef(step);
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    content.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [step]);

  const propose = async ({ recipient, amount, memo }: Payment) => {
    const sent = await tx.run(async (signer) => {
      const call = await openTreasury(contractId, signer).propose({ member: signer.address, recipient, amount, memo_hash: memoHash(memo) });
      const sent = await send(call);
      await untilReadable(contractId, sent.result);
      return sent;
    });
    reload();
    setTimeout(reload, 5_000); // the same lag, for the list of proposals
    if (!sent) {
      content.current?.focus({ preventScroll: true }); // the button that had it was disabled
      return;
    }
    notify.success(t.done);
    router.push(treasuryRoutes.proposal(contractId, sent.result) + memoFragment(memo));
  };

  // After "done", the next page is loading: a second click must not send a second proposal.
  const busy = tx.state.status === "pending" || tx.state.status === "done";
  const isMember = wallet.signer !== null && status.members.includes(wallet.signer.address);

  return (
    <TreasuryScreen
      title={t.title}
      description={t.description}
      back={{ href: treasuryRoutes.home(contractId), label: treasuryCopy.proposal.back }}
      width="form"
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
            <Section title={t.reviewTitle}>
              <Card>
                <dl className="flex flex-col gap-4">
                  <Row label={t.amountRow}>
                    {formatAmount(review.payment.amount)} {token.code}
                  </Row>
                  <Row label={t.recipient}>
                    <span className="font-mono text-label break-all">{review.payment.recipient}</span>
                  </Row>
                  <Row label={t.memo}>
                    <span className="whitespace-pre-wrap">{review.payment.memo}</span>
                  </Row>
                  {wallet.address && (
                    <Row label={t.proposer}>
                      <span className="font-mono text-label break-all">{wallet.address}</span>
                    </Row>
                  )}
                </dl>
              </Card>
              {[...amountWarnings(review.payment.amount, status), ...review.recipient].map((key) => (
                <Notice key={key} tone="warning" title={t.warnings[key].title}>
                  {t.warnings[key].body}
                </Notice>
              ))}
              <Notice title={t.publicTitle}>{t.publicBody}</Notice>
            </Section>

            <div className="flex flex-col gap-3">
              <TxNotice state={tx.state} />
              {tx.state.status === "failed" && tx.state.uncertain && (
                <div className="flex flex-col">
                  <p className="text-body text-text-1">{t.uncertain}</p>
                  {/* A new tab, so that the memo typed here is not lost. */}
                  <a
                    href={treasuryRoutes.home(contractId)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-12 items-center gap-1 self-start text-label text-text-1 underline underline-offset-4"
                  >
                    {t.openTreasury}
                    <Icon icon="external" size={14} />
                  </a>
                </div>
              )}
              <Button onClick={() => void propose(review.payment)} loading={busy} loadingLabel={treasuryCopy.tx.pendingLabel}>
                {t.submit}
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  tx.reset();
                  setReview(null);
                }}
                disabled={busy}
              >
                {t.edit}
              </Button>
            </div>
          </>
        ) : (
          <PaymentForm
            value={input}
            onChange={setInput}
            onSubmit={(payment, recipient) => {
              reload(); // the warnings compare with the balance and the cap of now
              setReview({ payment, recipient });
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
  onSubmit,
}: {
  value: PaymentInput;
  onChange: (value: PaymentInput) => void;
  onSubmit: (payment: Payment, recipient: PaymentWarning[]) => void;
}) {
  const { contractId, token } = useTreasury();
  const [showErrors, setShowErrors] = useState(false);
  const [checking, setChecking] = useState(false);
  const errors: PaymentErrors = (showErrors && parsePayment(value, contractId).errors) || {};
  const set = (change: Partial<PaymentInput>) => onChange({ ...value, ...change });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const { payment, errors: found } = parsePayment(value, contractId);
    if (!payment) {
      setShowErrors(true);
      document.getElementById(idOf(Object.keys(found)[0] as keyof PaymentInput))?.focus();
      return;
    }
    setChecking(true);
    onSubmit(payment, await recipientWarnings(token, payment.recipient));
  };

  return (
    <form noValidate onSubmit={(event) => void submit(event)}>
      <fieldset disabled={checking} className="flex min-w-0 flex-col gap-5">
        <TextField
          id={idOf("recipient")}
          label={t.recipient}
          hint={t.recipientHint}
          error={errors.recipient}
          value={value.recipient}
          onChange={(e) => set({ recipient: e.target.value })}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
        />
        <TextField
          id={idOf("amount")}
          label={t.amount(token.code)}
          error={errors.amount}
          inputMode="decimal"
          autoComplete="off"
          value={value.amount}
          onChange={(e) => set({ amount: e.target.value })}
        />
        <TextArea
          id={idOf("memo")}
          label={t.memo}
          hint={t.memoHint}
          error={errors.memo}
          value={value.memo}
          onChange={(e) => set({ memo: e.target.value })}
        />
        <Button type="submit" loading={checking} loadingLabel={t.checking}>
          {t.review}
        </Button>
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

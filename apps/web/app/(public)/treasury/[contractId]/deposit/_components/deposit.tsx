"use client";

import { useRef, useState, type FormEvent } from "react";
import { NATIVE_TOKEN, formatAmount, send } from "@lihim/treasury";
import { Amount, Button } from "@/components";
import { cn } from "@/lib/cn";
import { useQuery } from "@/lib/data/hooks";
import { truncateMiddle } from "@/lib/format";
import { openTreasury, tokenBalance } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import { errorMessage } from "@/lib/treasury/errors";
import { amountError, amountText, readAmount, roundDown } from "@/lib/treasury/payment";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { useTreasury } from "@/lib/treasury/treasury-context";
import { useTx } from "@/lib/treasury/use-tx";
import { useWallet } from "@/lib/treasury/wallet";
import { Address } from "../../../_components/address";
import { AmountField } from "../../../_components/amount-field";
import { focusField } from "../../../_components/focus-field";
import { FormActions } from "../../../_components/form-actions";
import { Point } from "../../../_components/point";
import { RefreshButton } from "../../../_components/refresh-button";
import { StaleNotice } from "../../../_components/stale-notice";
import { TreasuryScreen } from "../../../_components/treasury-screen";
import { TxConfirm } from "../../../_components/tx-confirm";
import { TxNotice } from "../../../_components/tx-notice";
import { WalletButton } from "../../../_components/wallet-button";
import { Fact, Facts } from "../../[proposalId]/_components/facts";
import { useHomeTitle } from "../../_components/use-home-title";
import { useReloadOn } from "../../_components/use-reload-on";

const t = treasuryCopy.deposit;
const AMOUNT_ID = "deposit-amount";

export function Deposit() {
  const { contractId, status, token, reading, reload } = useTreasury();
  const { signer, funded } = useWallet();
  const treasuryName = useHomeTitle(contractId);
  const readAgain = () => {
    reload();
    setTimeout(reload, 5_000); // the RPC node that answers the first read can be one ledger behind
  };
  const [text, setText] = useState("");
  const [showError, setShowError] = useState(false);
  // Also when the result comes late: the amount must not wait there to be sent again.
  const finished = () => {
    setText("");
    setShowError(false);
    readAgain();
  };
  const tx = useTx(`deposit:${contractId}`, finished);
  const [asking, setAsking] = useState(false);
  /** The balance before the last deposit, so that the old one is not shown as the new one. */
  const [before, setBefore] = useState<bigint | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const address = signer?.address ?? null;
  const own = useQuery(async () => (address ? tokenBalance(token.id, address) : null), [address, token.id, funded]);
  useReloadOn(status, own.reload);

  const unit = (value: bigint) => amountText(value, token.code);
  const amount = readAmount(text);
  // With no balance to compare, the token contract refuses an amount that is too large before the wallet signs.
  const error = amount === null ? amountError(text) : own.data != null && amount > own.data ? t.tooMuch(unit(own.data)) : undefined;
  const done = tx.state.status === "done";
  const open = asking && amount !== null && address !== null;

  const review = (event: FormEvent) => {
    event.preventDefault();
    if (!signer || tx.busy) return;
    if (error) {
      setShowError(true);
      focusField(AMOUNT_ID);
      return;
    }
    setAsking(true);
  };

  const deposit = async (amount: bigint) => {
    setBefore(status.balance);
    const sent = await tx.run(async (signer) => send(await openTreasury(contractId, signer).deposit({ from: signer.address, amount })));
    if (sent) finished();
    else readAgain();
    return sent;
  };

  return (
    <TreasuryScreen
      title={t.title}
      description={t.description}
      back={{ href: treasuryRoutes.home(contractId), label: treasuryCopy.proposal.back }}
      action={<RefreshButton onClick={reload} loading={reading} />}
      width="form"
      withFooter
    >
      <StaleNotice />
      <form ref={form} tabIndex={-1} noValidate onSubmit={review} className="flex flex-col gap-section outline-none">
        <div className="flex flex-col gap-4">
          <AmountField
            id={AMOUNT_ID}
            label={t.amount}
            unit={token.code}
            hint={
              // Its place is kept while the balance is read.
              <span className={cn("block text-label font-normal text-text-2", address && "min-h-[3lh] md:min-h-[2lh]")} title={own.data != null ? unit(own.data) : undefined}>
                {own.data != null && t.yours(unit(roundDown(own.data)))} {token.id === NATIVE_TOKEN && t.reserveHint}
              </span>
            }
            error={showError ? error : undefined}
            value={text}
            onChange={setText}
            disabled={tx.busy}
          />
          {own.status === "error" && (
            <Point tone="warning" title={t.noBalance}>
              {errorMessage(own.error)}
            </Point>
          )}
          {token.issuer && (
            <Facts>
              <Fact label={treasuryCopy.home.issuer(token.code)}>
                <Address value={token.issuer} />
              </Fact>
            </Facts>
          )}
        </div>
        <FormActions
          notice={
            !open && (
              <>
                <TxNotice state={tx.state} done={t.done} />
                {done && before !== null && (
                  <Facts>
                    <Fact label={t.newBalance}>
                      {status.balance === before ? (
                        treasuryCopy.execute.readingBalance
                      ) : (
                        <Amount value={formatAmount(status.balance)} unit={token.code} />
                      )}
                    </Fact>
                  </Facts>
                )}
              </>
            )
          }
        >
          {signer || tx.busy ? (
            <Button type="submit" icon="review" disabled={tx.state.status === "checking"}>
              {t.review}
            </Button>
          ) : (
            <>
              <p className="text-label font-normal text-text-2">{t.needWallet}</p>
              <WalletButton />
            </>
          )}
        </FormActions>
      </form>
      {amount !== null && address && (
        <TxConfirm
          open={open}
          onOpenChange={setAsking}
          tx={tx}
          title={t.confirmTitle(unit(amount))}
          body={`${t.finalTitle}. ${t.finalBody}`}
          summary={[
            { label: t.from, value: <span className="font-mono text-mono">{truncateMiddle(address, 4, 4)}</span> },
            { label: t.to, value: treasuryName },
            { label: t.balanceNow, value: <Amount value={formatAmount(status.balance)} unit={token.code} /> },
          ]}
          confirmLabel={t.confirm(unit(amount))}
          confirmIcon="deposit"
          onConfirm={() => deposit(amount)}
          onClosed={() => form.current?.focus({ preventScroll: true })}
        />
      )}
    </TreasuryScreen>
  );
}

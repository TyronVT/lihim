"use client";

import { useRef, useState, type FormEvent } from "react";
import { NATIVE_TOKEN, formatAmount, send } from "@lihim/treasury";
import { Button, Card, Notice, Section, TextField } from "@/components";
import { copy } from "@/lib/copy";
import { useQuery } from "@/lib/data/hooks";
import { openTreasury, tokenBalance } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import { errorMessage } from "@/lib/treasury/errors";
import { readAmount } from "@/lib/treasury/payment";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { useTreasury } from "@/lib/treasury/treasury-context";
import { useTx } from "@/lib/treasury/use-tx";
import { useWallet } from "@/lib/treasury/wallet";
import { Address } from "../../../_components/address";
import { StaleNotice } from "../../../_components/stale-notice";
import { TreasuryScreen } from "../../../_components/treasury-screen";
import { TxNotice } from "../../../_components/tx-notice";
import { WalletButton } from "../../../_components/wallet-button";
import { Fact, Facts } from "../../[proposalId]/_components/facts";
import { useReloadOn } from "../../_components/use-reload-on";

const t = treasuryCopy.deposit;
const AMOUNT_ID = "deposit-amount";

export function Deposit() {
  const { contractId, status, token, reading, reload } = useTreasury();
  const { signer, funded } = useWallet();
  const tx = useTx();
  const [text, setText] = useState("");
  const [showError, setShowError] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  const address = signer?.address ?? null;
  const own = useQuery(async () => (address ? tokenBalance(token.id, address) : null), [address, token.id, funded]);
  useReloadOn(status, own.reload);

  const unit = (value: bigint) => `${formatAmount(value)} ${token.code}`;
  const amount = readAmount(text);
  // With no balance to compare, the token contract refuses an amount that is too large before the wallet signs.
  const error =
    amount === null
      ? treasuryCopy.payment.invalidAmount
      : own.data != null && amount > own.data
        ? t.tooMuch(unit(own.data))
        : undefined;
  const pending = tx.state.status === "pending";

  const deposit = async (event: FormEvent) => {
    event.preventDefault();
    if (!signer) return;
    if (amount === null || error) {
      setShowError(true);
      document.getElementById(AMOUNT_ID)?.focus();
      return;
    }
    const sent = await tx.run(async (signer) => send(await openTreasury(contractId, signer).deposit({ from: signer.address, amount })));
    if (sent) {
      setText("");
      setShowError(false);
    }
    form.current?.focus({ preventScroll: true }); // the button that had it was disabled
    reload();
    setTimeout(reload, 5_000); // the RPC node that answers the first read can be one ledger behind
  };

  return (
    <TreasuryScreen
      title={t.title}
      description={t.description}
      back={{ href: treasuryRoutes.home(contractId), label: treasuryCopy.proposal.back }}
      width="form"
    >
      <StaleNotice />
      <Section
        title={t.balances}
        action={
          <Button variant="ghost" block={false} icon="retry" onClick={reload} loading={reading} loadingLabel={copy.common.loading}>
            {treasuryCopy.home.refresh}
          </Button>
        }
      >
        <Card>
          <Facts>
            <Fact label={t.treasury}>{unit(status.balance)}</Fact>
            {address && own.status !== "error" && (
              <Fact label={t.yours}>{own.data == null ? copy.common.loading : unit(own.data)}</Fact>
            )}
            {token.issuer && (
              <Fact label={treasuryCopy.home.issuer(token.code)}>
                <Address value={token.issuer} />
              </Fact>
            )}
          </Facts>
        </Card>
        {own.status === "error" && (
          <Notice tone="warning" title={t.noBalance}>
            {errorMessage(own.error)}
          </Notice>
        )}
      </Section>

      <form ref={form} tabIndex={-1} noValidate onSubmit={(event) => void deposit(event)} className="flex flex-col gap-5 outline-none">
        <TextField
          id={AMOUNT_ID}
          label={t.amount(token.code)}
          hint={token.id === NATIVE_TOKEN ? t.reserveHint : undefined}
          error={showError ? error : undefined}
          inputMode="decimal"
          autoComplete="off"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={pending}
        />
        <Notice tone="warning" title={t.finalTitle}>
          {t.finalBody}
        </Notice>
        <TxNotice state={tx.state} done={t.done} />
        {tx.state.status === "failed" && tx.state.uncertain && <p className="text-body text-text-1">{t.uncertain}</p>}
        {signer || pending ? (
          <Button type="submit" loading={pending} loadingLabel={treasuryCopy.tx.pendingLabel}>
            {t.title}
          </Button>
        ) : (
          <>
            <p className="text-body text-text-2">{t.needWallet}</p>
            <WalletButton />
          </>
        )}
      </form>
    </TreasuryScreen>
  );
}

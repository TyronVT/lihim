"use client";

import { useState } from "react";
import { send, type ConfigChange } from "@lihim/treasury";
import { Button, Notice, Panel, notify } from "@/components";
import { useNavigate } from "@/components/link";
import { openTreasury } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import { useDraft } from "@/lib/treasury/draft";
import { memoFragment, memoHash } from "@/lib/treasury/memo";
import { untilReadable } from "@/lib/treasury/proposals";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { settingsWarnings, toInput } from "@/lib/treasury/settings";
import { settingsDiff } from "@/lib/treasury/settings-diff";
import { useTreasury } from "@/lib/treasury/treasury-context";
import { useTx } from "@/lib/treasury/use-tx";
import { useWallet } from "@/lib/treasury/wallet";
import { focusField } from "../../../_components/focus-field";
import { FormActions } from "../../../_components/form-actions";
import { MemoField, MemoText } from "../../../_components/memo-text";
import { Point } from "../../../_components/point";
import { SettingsForm } from "../../../_components/settings-form";
import { StaleNotice } from "../../../_components/stale-notice";
import { TreasuryScreen } from "../../../_components/treasury-screen";
import { TxNotice } from "../../../_components/tx-notice";
import { useReview } from "../../../_components/use-review";
import { WalletButton } from "../../../_components/wallet-button";
import { SettingsList } from "../../[proposalId]/_components/proposal-content";

const t = treasuryCopy.proposeSettings;
const MEMO_FIELD = "settings-memo";

/** Form, then review. What was typed stays until the proposal exists; then its page opens. */
export function ProposeSettings() {
  const navigate = useNavigate();
  const { contractId, status, token, stale, reading, reload } = useTreasury();
  const { address, signer } = useWallet();
  const [today] = useState(() => toInput(status));
  // The settings of today are in the name: a draft that started from older ones would undo what changed since.
  const [input, setInput, clearInput] = useDraft(`settings:${contractId}:${JSON.stringify(today)}`, today);
  const [memo, setMemo, clearMemo] = useDraft(`settings-memo:${contractId}`, "");
  const [memoMissing, setMemoMissing] = useState(false);

  // Also for a result that comes after a reload of this page. The memo is still in the draft.
  const open = (id: unknown) => {
    reload();
    setTimeout(reload, 5_000); // the RPC node that answers the first read can be one ledger behind
    notify.success(t.done);
    navigate(treasuryRoutes.proposal(contractId, id as bigint) + memoFragment(memo), { replace: true });
    clearInput();
    clearMemo();
  };
  const tx = useTx(`propose-settings:${contractId}`, open);
  // Once it is sent, the button stays busy until the proposal's page opens.
  const busy = tx.busy || tx.state.status === "done";
  const { review, show, back, content } = useReview<ConfigChange>(busy, tx.reset);

  const propose = async (change: ConfigChange) => {
    const sent = await tx.run(async (signer) => {
      const call = await openTreasury(contractId, signer).propose_config({ member: signer.address, ...change, memo_hash: memoHash(memo) });
      const sent = await send(call);
      await untilReadable(contractId, sent.result);
      return sent;
    });
    if (sent) open(sent.result);
    else content.current?.focus({ preventScroll: true }); // the button that had it was disabled
  };

  const notMember = address !== null && !status.members.includes(address) && (
    <Notice title={treasuryCopy.home.notMemberTitle}>{t.notMember}</Notice>
  );
  const diff = review && settingsDiff(status, review, token.code);
  const changes = diff !== null && diff.settings.length + diff.members.length > 0;
  const home = { href: treasuryRoutes.home(contractId), label: treasuryCopy.proposal.back };

  return (
    <TreasuryScreen
      title={t.title}
      description={review ? undefined : t.description}
      back={review && !busy ? { href: treasuryRoutes.proposeSettings(contractId), label: t.edit, onBack: back } : home}
      width={review || notMember ? "form" : "full"}
      withFooter={review !== null || !notMember}
    >
      <div ref={content} tabIndex={-1} className="flex flex-col gap-section outline-none">
        {!review ? (
          notMember || (
            <SettingsForm
              value={input}
              onChange={setInput}
              fixedToken={token}
              notice={<TxNotice state={tx.state} />}
              disabled={busy}
              submitLabel={t.review}
              onSubmit={(settings) => {
                if (!memo.trim()) {
                  setMemoMissing(true);
                  focusField(MEMO_FIELD);
                  return;
                }
                // Another proposal can have changed the settings since this page opened.
                reload();
                show(settings);
              }}
            >
              <Panel title={t.memoTitle}>
                <MemoField
                  id={MEMO_FIELD}
                  label={t.memo}
                  hint={t.memoHint}
                  error={memoMissing && !memo.trim() ? t.memoMissing : undefined}
                  value={memo}
                  onChange={setMemo}
                />
              </Panel>
            </SettingsForm>
          )
        ) : !changes ? (
          <>
            <StaleNotice />
            <Notice
              title={t.nothingTitle}
              action={
                <Button icon="edit" onClick={back} disabled={busy}>
                  {t.edit}
                </Button>
              }
            >
              {t.nothing}
            </Notice>
          </>
        ) : (
          <>
            <StaleNotice />
            <Panel
              title={t.reviewTitle}
              action={
                <Button variant="ghost" block={false} icon="edit" className="-mr-4" aria-label={t.edit} onClick={back} disabled={busy}>
                  {treasuryCopy.payment.editShort}
                </Button>
              }
            >
              <div className="flex flex-col gap-4">
                <SettingsList {...diff} address={address} />
                <p className="text-label font-normal text-text-2">{treasuryCopy.proposal.change.rest}</p>
                <div className="flex flex-col gap-1 border-t border-border pt-4">
                  <p className="text-label text-text-2">{t.memo}</p>
                  <MemoText text={memo} />
                  <p className="text-caption text-text-3">{t.memoShare}</p>
                </div>
              </div>
            </Panel>
            <Panel title={treasuryCopy.payment.beforeTitle}>
              <div className="flex flex-col gap-4">
                {address && status.members.includes(address) && !review.members.includes(address) && (
                  <Point tone="warning" title={t.removeSelf.title}>
                    {t.removeSelf.body}
                  </Point>
                )}
                {settingsWarnings(review, address)
                  .filter((key) => key !== "notMember")
                  .map((key) => (
                    <Point key={key} tone="warning" title={treasuryCopy.settings.warnings[key].title}>
                      {treasuryCopy.settings.warnings[key].body}
                    </Point>
                  ))}
                <Point title={t.openTitle}>
                  <div className="flex flex-col gap-2">
                    <p>{t.open}</p>
                    <p>{t.openRemoved}</p>
                    <p>{t.openOthers}</p>
                  </div>
                </Point>
              </div>
            </Panel>
            {notMember || (
              <FormActions notice={<TxNotice state={tx.state} />}>
                {signer || busy ? (
                  <Button
                    icon="send"
                    onClick={() => void propose(review)}
                    // It replaces every setting, so the review must compare with the settings of now.
                    disabled={reading || stale || tx.state.status === "checking"}
                    loading={busy && tx.state.status !== "checking"}
                    loadingLabel={treasuryCopy.tx.pendingLabel}
                  >
                    {t.submit}
                  </Button>
                ) : (
                  <>
                    <p className="text-label font-normal text-text-2">{t.needWallet}</p>
                    <WalletButton />
                  </>
                )}
              </FormActions>
            )}
          </>
        )}
      </div>
    </TreasuryScreen>
  );
}

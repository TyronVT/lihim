"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { send, type ConfigChange } from "@lihim/treasury";
import { Button, Card, Icon, Notice, Section, TextArea, notify } from "@/components";
import { openTreasury } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import { memoFragment, memoHash } from "@/lib/treasury/memo";
import { untilReadable } from "@/lib/treasury/proposals";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { settingsWarnings, toInput } from "@/lib/treasury/settings";
import { settingsDiff } from "@/lib/treasury/settings-diff";
import { useTreasury } from "@/lib/treasury/treasury-context";
import { useTx } from "@/lib/treasury/use-tx";
import { useWallet } from "@/lib/treasury/wallet";
import { SettingsForm } from "../../../_components/settings-form";
import { SettingsWarnings } from "../../../_components/settings-warnings";
import { StaleNotice } from "../../../_components/stale-notice";
import { TreasuryScreen } from "../../../_components/treasury-screen";
import { TxNotice } from "../../../_components/tx-notice";
import { WalletButton } from "../../../_components/wallet-button";
import { SettingsList } from "../../[proposalId]/_components/proposal-content";

const t = treasuryCopy.proposeSettings;

/** Form, then review with the memo. What was typed stays until the proposal exists; then its page opens. */
export function ProposeSettings() {
  const router = useRouter();
  const { contractId, status, token, stale, reading, reload } = useTreasury();
  const { address, signer } = useWallet();
  const tx = useTx();
  const [input, setInput] = useState(() => toInput(status));
  const [review, setReview] = useState<ConfigChange | null>(null);
  const [memo, setMemo] = useState("");
  const [memoMissing, setMemoMissing] = useState(false);
  const memoField = useRef<HTMLTextAreaElement>(null);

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

  const propose = async (change: ConfigChange) => {
    if (!memo.trim()) {
      setMemoMissing(true);
      memoField.current?.focus();
      return;
    }
    const sent = await tx.run(async (signer) =>
      send(await openTreasury(contractId, signer).propose_config({ member: signer.address, ...change, memo_hash: memoHash(memo) })),
    );
    if (!sent) {
      content.current?.focus({ preventScroll: true }); // the button that had it was disabled
      return;
    }
    await untilReadable(contractId, sent.result);
    reload();
    setTimeout(reload, 5_000); // the same lag, for the list of proposals
    notify.success(t.done);
    router.push(treasuryRoutes.proposal(contractId, sent.result) + memoFragment(memo));
  };

  const edit = () => {
    tx.reset();
    setReview(null);
  };

  const notMember = address !== null && !status.members.includes(address) && (
    <Notice tone="warning" title={treasuryCopy.home.notMemberTitle}>
      {t.notMember}
    </Notice>
  );
  const diff = review && settingsDiff(status, review, token.code);
  const changes = diff !== null && diff.settings.length + diff.members.length > 0;
  // Once it is sent, the button stays busy until the proposal's page opens.
  const pending = tx.state.status === "pending" || tx.state.status === "done";

  return (
    <TreasuryScreen
      title={t.title}
      description={t.description}
      back={{ href: treasuryRoutes.home(contractId), label: treasuryCopy.proposal.back }}
      width="form"
    >
      <div ref={content} tabIndex={-1} className="flex flex-col gap-section outline-none">
        {!review ? (
          notMember || (
            <SettingsForm
              value={input}
              onChange={setInput}
              fixedToken={token}
              submitLabel={t.review}
              onSubmit={(settings) => {
                // Another proposal can have changed the settings since this page opened.
                reload();
                setReview(settings);
              }}
            />
          )
        ) : (
          <>
            <StaleNotice />
            <Section title={t.reviewTitle}>
              {changes ? (
                <>
                  <Card className="flex flex-col gap-4">
                    <SettingsList {...diff} address={address} />
                    <p className="text-label text-text-2">{treasuryCopy.proposal.change.rest}</p>
                  </Card>
                  {address && status.members.includes(address) && !review.members.includes(address) && (
                    <Notice tone="warning" title={t.removeSelf.title}>
                      {t.removeSelf.body}
                    </Notice>
                  )}
                  <SettingsWarnings warnings={settingsWarnings(review, address).filter((warning) => warning !== "notMember")} />
                  <Notice title={t.openTitle}>
                    <div className="flex flex-col gap-2">
                      <p>{t.open}</p>
                      <p>{t.openRemoved}</p>
                      <p>{t.openOthers}</p>
                    </div>
                  </Notice>
                </>
              ) : (
                <Notice title={t.nothingTitle}>{t.nothing}</Notice>
              )}
            </Section>

            {changes && (
              <div className="flex flex-col gap-2">
                <TextArea
                  ref={memoField}
                  label={t.memo}
                  hint={t.memoHint}
                  error={memoMissing && !memo.trim() ? t.memoMissing : undefined}
                  value={memo}
                  onChange={(event) => setMemo(event.target.value)}
                  disabled={pending}
                />
                <p className="text-label text-text-2">{t.memoShare}</p>
              </div>
            )}

            <div className="flex flex-col gap-3">
              <TxNotice state={tx.state} />
              {tx.state.status === "failed" && tx.state.uncertain && (
                <>
                  <p className="text-body text-text-1">{t.uncertain}</p>
                  {/* A new tab, so that the memo typed here is not lost. */}
                  <a
                    href={treasuryRoutes.home(contractId)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-12 items-center gap-1 self-start text-label text-text-1 underline underline-offset-4"
                  >
                    {treasuryCopy.payment.openTreasury}
                    <Icon icon="external" size={14} />
                  </a>
                </>
              )}
              {changes &&
                (notMember ||
                  (signer || pending ? (
                    <Button
                      onClick={() => void propose(review)}
                      // It replaces every setting, so the review must compare with the settings of now.
                      disabled={reading || stale}
                      loading={pending}
                      loadingLabel={treasuryCopy.tx.pendingLabel}
                    >
                      {t.submit}
                    </Button>
                  ) : (
                    <>
                      <p className="text-body text-text-2">{t.needWallet}</p>
                      <WalletButton />
                    </>
                  )))}
              <Button variant="secondary" onClick={edit} disabled={pending}>
                {t.edit}
              </Button>
            </div>
          </>
        )}
      </div>
    </TreasuryScreen>
  );
}

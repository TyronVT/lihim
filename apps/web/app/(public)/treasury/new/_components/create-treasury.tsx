"use client";

import { useEffect, useRef } from "react";
import { LihimTreasury, type ConfigChange } from "@lihim/treasury";
import { Button, Icon, Section, SummaryList, notify } from "@/components";
import { useNavigate } from "@/components/link";
import { NETWORK, WASM_HASH, explorerUrl, type Token } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import { describeSettings } from "@/lib/treasury/describe";
import { useDraft } from "@/lib/treasury/draft";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { saveTreasury } from "@/lib/treasury/saved";
import { MAX_MEMBERS, NEW_TREASURY, parseSettings, settingsWarnings, withCounts } from "@/lib/treasury/settings";
import { useTx } from "@/lib/treasury/use-tx";
import { useWallet } from "@/lib/treasury/wallet";
import { FormActions } from "../../_components/form-actions";
import { SettingsForm } from "../../_components/settings-form";
import { SettingsWarnings } from "../../_components/settings-warnings";
import { TreasuryScreen } from "../../_components/treasury-screen";
import { TxNotice } from "../../_components/tx-notice";
import { useReview } from "../../_components/use-review";
import { WalletButton } from "../../_components/wallet-button";

const t = treasuryCopy.create;

/** Form, then review. What was typed stays until the treasury exists; then its own page opens. */
export function CreateTreasury() {
  const navigate = useNavigate();
  const { status, address, signer } = useWallet();
  const [input, setInput, clearInput] = useDraft("create", NEW_TREASURY);
  // Also for a result that comes after a reload of this page.
  const open = (contractId: string) => {
    saveTreasury(contractId); // here too, so that a failed first read does not lose the ID
    notify.success(t.done);
    navigate(treasuryRoutes.home(contractId), { replace: true });
    clearInput();
  };
  const tx = useTx("create", (returned) => open(String(returned)));
  // After "done", the next page is loading: a second click must not create a second treasury.
  const pending = tx.busy || tx.state.status === "done";
  const { review, show, back, content } = useReview<{ settings: ConfigChange; token: Token }>(pending, tx.reset);

  // The creator is usually a member, and forgets this easily. Only once, so that it can be removed.
  const offered = useRef(false);
  useEffect(() => {
    if (!address || offered.current) return;
    offered.current = true;
    if (input.members.every((member) => !member.trim())) setInput({ ...input, members: [address, ...input.members.slice(1)] });
  }, [address, input, setInput]);

  const create = async ({ settings }: { settings: ConfigChange }) => {
    const sent = await tx.run((signer) =>
      LihimTreasury.create(settings, {
        ...NETWORK,
        wasmHash: WASM_HASH,
        publicKey: signer.address,
        signTransaction: signer.signTransaction,
      }),
    );
    if (!sent) {
      content.current?.focus({ preventScroll: true }); // the button that had it was disabled
      return;
    }
    open(sent.treasury.options.contractId);
  };

  const addMe = ({ settings: { members }, token }: { settings: ConfigChange; token: Token }) => {
    const next = { ...input, members: [...members, address!] };
    setInput(next);
    // From what was typed, because a vote count that nobody set follows the number of members.
    const { settings } = parseSettings(withCounts(next));
    if (settings) show({ settings, token });
  };

  return (
    <TreasuryScreen
      title={t.title}
      description={review ? undefined : t.description}
      back={
        review && !pending
          ? { href: treasuryRoutes.create, label: t.edit, onBack: back }
          : { href: treasuryRoutes.start, label: treasuryCopy.start.savedTitle }
      }
      width={review ? "form" : "full"}
      withFooter
    >
      <div ref={content} tabIndex={-1} className="flex flex-col gap-section outline-none">
        {review ? (
          <>
            {/* First, because on a phone the button is pinned and the end of the page can stay unread. */}
            <SettingsWarnings
              warnings={settingsWarnings(review.settings, address)}
              onAddMe={!pending && review.settings.members.length < MAX_MEMBERS ? () => addMe(review) : undefined}
            />
            <Section
              title={t.reviewTitle}
              action={
                <Button variant="ghost" block={false} icon="edit" className="-mr-4" aria-label={t.edit} onClick={back} disabled={pending}>
                  {t.editShort}
                </Button>
              }
            >
              <SummaryList
                className="bg-surface"
                items={[
                  {
                    label: treasuryCopy.settings.members,
                    value: (
                      <ol className="flex flex-col gap-2 text-left">
                        {review.settings.members.map((member) => (
                          <li key={member} className="font-mono text-mono break-all">
                            {member}
                            {member === address && <span className="font-sans text-caption font-medium text-text-2"> {t.you}</span>}
                          </li>
                        ))}
                      </ol>
                    ),
                  },
                  {
                    label: t.token,
                    value: (
                      <>
                        {review.token.code}
                        {review.token.issuer && (
                          <span className="block text-left text-caption break-all text-text-2">
                            <span className="block">{t.tokenIssuer(review.token.issuer)}</span>
                            <span className="block">{t.tokenContract(review.token.id)}</span>
                          </span>
                        )}
                      </>
                    ),
                  },
                  ...describeSettings(review.settings.config, review.settings.members.length, review.token.code),
                ]}
              />
              <p className="text-label text-text-2">
                <strong className="font-semibold text-text-1">{t.tokenNever}</strong> {t.othersByProposal}
              </p>
            </Section>

            <FormActions
              notice={
                <>
                  <TxNotice state={tx.state} />
                  {tx.state.status === "failed" && tx.state.uncertain && address && (
                    <div className="flex flex-col">
                      <p className="text-label text-text-1">{t.uncertain}</p>
                      <a
                        href={explorerUrl.account(address)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-12 items-center gap-1 self-start text-label text-text-1 underline underline-offset-4 pressable-row"
                      >
                        {t.openAccount}
                        <Icon icon="external" size={16} />
                      </a>
                    </div>
                  )}
                </>
              }
            >
              {signer || pending ? (
                <Button icon="treasury" onClick={() => void create(review)} loading={pending} loadingLabel={treasuryCopy.tx.pendingLabel}>
                  {t.submit}
                </Button>
              ) : (
                <>
                  <p className="text-label text-text-2">{t.needWallet}</p>
                  <WalletButton />
                </>
              )}
            </FormActions>
          </>
        ) : (
          <SettingsForm
            value={input}
            onChange={setInput}
            notice={
              <>
                {/* In view from the start. The form can be filled in without a wallet. */}
                {!signer && status !== "loading" && <p className="text-label font-normal text-text-2">{t.needWallet}</p>}
                {/* A transaction from before a reload can still be on its way. */}
                <TxNotice state={tx.state} />
              </>
            }
            disabled={pending}
            submitLabel={t.review}
            onSubmit={(settings, token) => show({ settings, token })}
          />
        )}
      </div>
    </TreasuryScreen>
  );
}

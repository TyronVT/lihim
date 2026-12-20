"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LihimTreasury, type ConfigChange } from "@lihim/treasury";
import { Button, Card, Icon, Section, notify } from "@/components";
import { NETWORK, WASM_HASH, explorerUrl, type Token } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import { describeSettings } from "@/lib/treasury/describe";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { saveTreasury } from "@/lib/treasury/saved";
import { NEW_TREASURY, settingsWarnings } from "@/lib/treasury/settings";
import { useTx } from "@/lib/treasury/use-tx";
import { useWallet } from "@/lib/treasury/wallet";
import { SettingsForm } from "../../_components/settings-form";
import { SettingsWarnings } from "../../_components/settings-warnings";
import { TreasuryScreen } from "../../_components/treasury-screen";
import { TxNotice } from "../../_components/tx-notice";
import { WalletButton } from "../../_components/wallet-button";

const t = treasuryCopy.create;

/** Form, then review. What was typed stays until the treasury exists; then its own page opens. */
export function CreateTreasury() {
  const router = useRouter();
  const { address, signer } = useWallet();
  const tx = useTx();
  const [input, setInput] = useState(NEW_TREASURY);
  const [review, setReview] = useState<{ settings: ConfigChange; token: Token } | null>(null);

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
    const { contractId } = sent.treasury.options;
    saveTreasury(contractId); // here too, so that a failed first read does not lose the ID
    notify.success(t.done);
    router.push(treasuryRoutes.home(contractId));
  };

  const edit = () => {
    tx.reset();
    setReview(null);
  };

  // After "done", the next page is loading: a second click must not create a second treasury.
  const pending = tx.state.status === "pending" || tx.state.status === "done";

  return (
    <TreasuryScreen
      title={t.title}
      description={t.description}
      back={{ href: treasuryRoutes.start, label: treasuryCopy.area.title }}
      width="form"
    >
      <div ref={content} tabIndex={-1} className="flex flex-col gap-section outline-none">
        {review ? (
          <>
            <Section title={t.reviewTitle}>
              <Card>
                <dl className="flex flex-col">
                  <Row label={treasuryCopy.settings.members}>
                    <ol className="flex flex-col gap-2">
                      {review.settings.members.map((member) => (
                        <li key={member} className="font-mono text-label break-all">
                          {member}
                          {member === address && <span className="font-sans text-text-2"> ({t.you})</span>}
                        </li>
                      ))}
                    </ol>
                  </Row>
                  <Row label={t.token}>
                    <p>{review.token.code}</p>
                    {review.token.issuer && (
                      <>
                        <p className="text-label break-all text-text-2">{t.tokenIssuer(review.token.issuer)}</p>
                        <p className="text-label break-all text-text-2">{t.tokenContract(review.token.id)}</p>
                      </>
                    )}
                  </Row>
                  {describeSettings(review.settings.config, review.settings.members.length, review.token.code).map((row) => (
                    <Row key={row.key} label={row.label}>
                      {row.value}
                    </Row>
                  ))}
                </dl>
              </Card>
              <p className="text-body text-text-1">
                <strong>{t.tokenNever}</strong> {t.othersByProposal}
              </p>
              <SettingsWarnings warnings={settingsWarnings(review.settings, address)} />
            </Section>

            <div className="flex flex-col gap-3">
              <TxNotice state={tx.state} />
              {tx.state.status === "failed" && tx.state.uncertain && address && (
                <div className="flex flex-col">
                  <p className="text-body text-text-1">{t.uncertain}</p>
                  <a
                    href={explorerUrl.account(address)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-12 items-center gap-1 self-start text-label text-text-1 underline underline-offset-4"
                  >
                    {t.openAccount}
                    <Icon icon="external" size={14} />
                  </a>
                </div>
              )}
              {signer || pending ? (
                <Button onClick={() => void create(review)} loading={pending} loadingLabel={treasuryCopy.tx.pendingLabel}>
                  {t.submit}
                </Button>
              ) : (
                <>
                  <p className="text-body text-text-2">{t.needWallet}</p>
                  <WalletButton />
                </>
              )}
              <Button variant="secondary" onClick={edit} disabled={pending}>
                {t.edit}
              </Button>
            </div>
          </>
        ) : (
          <SettingsForm
            value={input}
            onChange={setInput}
            submitLabel={t.review}
            onSubmit={(settings, token) => setReview({ settings, token })}
          />
        )}
      </div>
    </TreasuryScreen>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-b border-border py-3 first:pt-0 last:border-b-0 last:pb-0">
      <dt className="text-caption text-text-3">{label}</dt>
      <dd className="text-body text-text-1">{children}</dd>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { NATIVE_TOKEN, type ConfigChange } from "@lihim/treasury";
import { AddCard, Button, Field, Icon, Panel, SegmentedControl, Select, Stepper, TextField, notify } from "@/components";
import { controlBase } from "@/components/form";
import { cn } from "@/lib/cn";
import { loadToken, type Token } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import { describeSettings } from "@/lib/treasury/describe";
import { errorMessage } from "@/lib/treasury/errors";
import {
  MAX_MEMBERS,
  MIN_MEMBERS,
  checkSettings,
  parseSettings,
  plannedMembers,
  withCounts,
  type DurationInput,
  type DurationKey,
  type DurationUnit,
  type SettingsErrors,
  type SettingsInput,
} from "@/lib/treasury/settings";
import { useWallet } from "@/lib/treasury/wallet";
import { AddressField } from "./address-field";
import { focusField } from "./focus-field";
import { FormActions } from "./form-actions";

const t = treasuryCopy.settings;
const XLM: Token = { id: NATIVE_TOKEN, code: "XLM", issuer: null };
/** "1 day", but "2 days". Only the chosen unit has the number beside it. */
const unitsFor = ({ count, unit }: DurationInput) =>
  (Object.entries(t.units) as [DurationUnit, string][]).map(([value, label]) => ({
    value,
    label: value === unit && count.trim() === "1" ? t.unitsOne[unit] : label,
  }));
const idOf = (key: keyof SettingsErrors) => `settings-${key}`;

export interface SettingsFormProps {
  /** The parent keeps what was typed, so it is still there after the review or a failed transaction. */
  value: SettingsInput;
  onChange: (value: SettingsInput) => void;
  /** The token of a treasury that exists. It is shown, and it cannot be changed. */
  fixedToken?: Token;
  /** More at the end of the form. */
  children?: ReactNode;
  /** Next to the button: what happened to a transaction. */
  notice?: ReactNode;
  disabled?: boolean;
  submitLabel: string;
  /** Called only with settings that pass every check, and with a token that a treasury can hold. */
  onSubmit: (settings: ConfigChange, token: Token) => void;
}

/**
 * The members and settings of a treasury, with the contract's checks next to each field. With enough
 * room, a summary stays in view on the right. Give TreasuryScreen `width="full"` and `withFooter`.
 */
export function SettingsForm({ value: typed, onChange, fixedToken, children, notice, disabled, submitLabel, onSubmit }: SettingsFormProps) {
  const [showErrors, setShowErrors] = useState(false);
  const [checking, setChecking] = useState(false);
  /** What the network said about a token. It applies only while that token is in the field. */
  const [refusedToken, setRefusedToken] = useState<{ id: string; message: string } | null>(null);
  /** Comes back when the person tries XLM and then the other token again. */
  const [otherToken, setOtherToken] = useState(typed.token === NATIVE_TOKEN ? "" : typed.token);

  const { address } = useWallet();
  const value = withCounts(typed);
  const errors: SettingsErrors = (showErrors && parseSettings(value).errors) || {};
  if (refusedToken && refusedToken.id === value.token.trim()) errors.token ??= refusedToken.message;
  const members = plannedMembers(value);
  const set = (change: Partial<SettingsInput>) => onChange({ ...typed, ...change });

  const latest = useRef(typed);
  useEffect(() => {
    latest.current = typed;
  });

  const addMember = () => {
    flushSync(() => set({ members: [...value.members, ""] }));
    focusField(idOf(`member-${value.members.length}`));
  };
  const removeMember = (index: number) => {
    const removed = value.members[index]!;
    flushSync(() => set({ members: value.members.filter((_, i) => i !== index) }));
    focusField(idOf(`member-${Math.max(0, index - 1)}`));
    if (removed.trim()) {
      notify.undo(t.memberRemoved(index + 1), () => {
        const now = latest.current;
        if (now.members.length < MAX_MEMBERS) onChange({ ...now, members: now.members.toSpliced(index, 0, removed) });
      });
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const { settings, errors: found } = parseSettings(value);
    if (!settings) {
      setShowErrors(true);
      focusField(idOf(Object.keys(found)[0] as keyof SettingsErrors));
      return;
    }
    const id = settings.config.token;
    const known = fixedToken ?? (id === NATIVE_TOKEN ? XLM : null);
    if (known) return onSubmit(settings, known);

    // The contract does not check its token, and the token can never change.
    setChecking(true);
    let refusal: string = t.notAssetToken;
    const token = await loadToken(id).catch((error: unknown) => {
      refusal = errorMessage(error);
      return null;
    });
    setChecking(false);
    if (token) return onSubmit(settings, token);
    flushSync(() => setRefusedToken({ id, message: refusal }));
    focusField(idOf("token"));
  };

  const isXlm = value.token === NATIVE_TOKEN;
  const tokenCode = fixedToken?.code ?? (isXlm ? XLM.code : null);

  const duration = (key: DurationKey, label: string, hint: string) => {
    const id = idOf(key);
    const error = errors[key];
    return (
      <Field id={id} label={label} hint={hint} error={error}>
        <div className="flex gap-2">
          <input
            id={id}
            inputMode="numeric"
            autoComplete="off"
            value={value[key].count}
            onChange={(e) => set({ [key]: { ...value[key], count: e.target.value } })}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : `${id}-hint`}
            className={cn(controlBase, "h-12 min-w-0 flex-1 tabular lg:h-11")}
          />
          <Select
            label={t.unitOf(label)}
            hideLabel
            value={value[key].unit}
            onValueChange={(unit) => set({ [key]: { ...value[key], unit } })}
            options={unitsFor(value[key])}
            className="w-34 shrink-0"
          />
        </div>
      </Field>
    );
  };

  const count = (key: "threshold" | "cancel_quorum", label: string, hint: string) => (
    <Stepper
      id={idOf(key)}
      label={label}
      hint={hint}
      error={errors[key]}
      min={1}
      max={members}
      unit={t.ofMembers(members)}
      value={Number(value[key])}
      onChange={(n) => set({ [key]: String(n) })}
    />
  );

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="@container">
      <fieldset
        disabled={checking || disabled}
        className="flex min-w-0 flex-col gap-section @min-[880px]:grid @min-[880px]:grid-cols-[minmax(0,1fr)_320px] @min-[880px]:items-start"
      >
        <div className="flex min-w-0 flex-col gap-section">
          <Panel title={t.members}>
            <div className="flex flex-col gap-4">
              <p className="text-label font-normal text-text-2">{t.membersHint}</p>
              <ol className="flex flex-col gap-4">
                {value.members.map((member, i) => (
                  <li key={i} className="flex items-start gap-1">
                    <AddressField
                      id={idOf(`member-${i}`)}
                      label={member.trim() === address ? `${t.member(i + 1)} · ${treasuryCopy.wallet.you}` : t.member(i + 1)}
                      error={errors[`member-${i}`]}
                      value={member}
                      onChange={(e) => set({ members: value.members.map((m, j) => (j === i ? e.target.value : m)) })}
                      className="min-w-0 flex-1"
                    />
                    {value.members.length > MIN_MEMBERS && (
                      <button
                        type="button"
                        aria-label={t.removeMember(i + 1)}
                        title={t.removeMember(i + 1)}
                        onClick={() => removeMember(i)}
                        className="mt-7 -mr-2 inline-flex size-12 shrink-0 items-center justify-center rounded-md text-text-2 pressable hover:bg-surface-raised hover:text-text-1 lg:size-11"
                      >
                        <Icon icon="close" />
                      </button>
                    )}
                  </li>
                ))}
              </ol>
              {value.members.length < MAX_MEMBERS && <AddCard onClick={addMember}>{t.addMember}</AddCard>}
            </div>
          </Panel>

          <Panel title={t.quorums}>
            <div className="grid gap-5 @min-[640px]:grid-cols-2">
              {count("threshold", t.rows.threshold, t.thresholdHint)}
              {count("cancel_quorum", t.rows.cancelQuorum, t.cancelQuorumHint)}
            </div>
          </Panel>

          <Panel title={t.spending}>
            <div className="flex flex-col gap-5">
              {fixedToken ? (
                <div className="flex flex-col gap-1">
                  <p className="text-label text-text-2">{t.token}</p>
                  <p className="text-body text-text-1">{fixedToken.code}</p>
                  <p className="font-mono text-caption break-all text-text-2">{fixedToken.id}</p>
                  <p className="text-caption text-text-3">{t.tokenFixed}</p>
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-2">
                    <SegmentedControl
                      label={t.token}
                      value={isXlm ? "xlm" : "other"}
                      onValueChange={(choice) => set({ token: choice === "xlm" ? NATIVE_TOKEN : otherToken })}
                      options={[
                        { value: "xlm", label: t.tokenXlm, icon: "treasury" },
                        { value: "other", label: t.tokenOther, icon: "edit" },
                      ]}
                      disabled={checking}
                    />
                    <p className="text-caption text-text-3">{t.tokenFixed}</p>
                  </div>
                  {!isXlm && (
                    <AddressField
                      id={idOf("token")}
                      label={t.tokenId}
                      hint={t.tokenIdHint}
                      error={errors.token}
                      value={value.token}
                      onChange={(e) => {
                        setRefusedToken(null);
                        setOtherToken(e.target.value);
                        set({ token: e.target.value });
                      }}
                    />
                  )}
                </div>
              )}
              <div className="grid gap-5 @min-[640px]:grid-cols-2">
                <TextField
                  id={idOf("spend_cap")}
                  label={t.capLabel(tokenCode)}
                  hint={t.capHint}
                  error={errors.spend_cap}
                  inputMode="decimal"
                  autoComplete="off"
                  value={value.spend_cap}
                  onChange={(e) => set({ spend_cap: e.target.value })}
                />
                {duration("spend_period", t.period, t.periodHint)}
              </div>
            </div>
          </Panel>

          <Panel title={t.times}>
            <div className="grid gap-5 @min-[640px]:grid-cols-2">
              {duration("voting_window", t.rows.voting, t.votingHint)}
              {duration("reveal_window", t.rows.reveal, t.revealHint)}
              {duration("execution_delay", t.rows.delay, t.delayHint)}
              {duration("expiry", t.rows.expiry, t.expiryHint)}
            </div>
          </Panel>
          {children}
        </div>

        <div className="flex flex-col gap-5 @min-[880px]:sticky @min-[880px]:top-(--rail-top,32px)">
          <Summary value={value} tokenCode={tokenCode} />
          <FormActions notice={notice}>
            <Button type="submit" size="large" icon="review" loading={checking} loadingLabel={treasuryCopy.create.checking}>
              {submitLabel}
            </Button>
          </FormActions>
        </div>
      </fieldset>
    </form>
  );
}

/** What the form says so far, in the words of the review. Only where it fits beside the form. */
function Summary({ value, tokenCode }: { value: SettingsInput; tokenCode: string | null }) {
  const { settings, errors } = checkSettings(value);
  const wrong: Record<string, string | undefined> = { ...errors, spend_cap: errors.spend_cap ?? errors.spend_period };
  return (
    <Panel title={t.summary} className="hidden @min-[880px]:block">
      <dl className="flex flex-col gap-3">
        {describeSettings(settings.config, plannedMembers(value), tokenCode ?? "").map(({ key, label, value }) => (
          <div key={key}>
            <dt className="text-label text-text-2">{label}</dt>
            <dd className={cn("text-body wrap-anywhere tabular", wrong[key] ? "text-text-3" : "text-text-1")}>{wrong[key] ? t.notSet : value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

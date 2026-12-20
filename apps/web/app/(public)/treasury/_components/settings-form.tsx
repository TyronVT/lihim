"use client";

import { useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { NATIVE_TOKEN, type ConfigChange } from "@lihim/treasury";
import { Button, Field, Icon, Section, SegmentedControl, TextField } from "@/components";
import { loadToken, type Token } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import { errorMessage } from "@/lib/treasury/errors";
import {
  MAX_MEMBERS,
  MIN_MEMBERS,
  memberCount,
  parseSettings,
  type DurationKey,
  type DurationUnit,
  type SettingsErrors,
  type SettingsInput,
} from "@/lib/treasury/settings";

const t = treasuryCopy.settings;
const XLM: Token = { id: NATIVE_TOKEN, code: "XLM", issuer: null };
const idOf = (key: keyof SettingsErrors) => `settings-${key}`;
const focusField = (key: keyof SettingsErrors) => document.getElementById(idOf(key))?.focus();

// Same look as the shared TextField control: a time has two controls under one label.
const control =
  "h-12 min-w-0 rounded-sm border border-border-control bg-surface px-3 text-body text-text-1 " +
  "transition-[border-color] duration-fast hover:border-text-3 aria-invalid:border-danger disabled:opacity-40";

export interface SettingsFormProps {
  /** The parent keeps what was typed, so it is still there after the review or a failed transaction. */
  value: SettingsInput;
  onChange: (value: SettingsInput) => void;
  /** The token of a treasury that exists. It is shown, and it cannot be changed. */
  fixedToken?: Token;
  submitLabel: string;
  /** Called only with settings that pass every check, and with a token that a treasury can hold. */
  onSubmit: (settings: ConfigChange, token: Token) => void;
}

/** The members and settings of a treasury, with the contract's checks next to each field. */
export function SettingsForm({ value, onChange, fixedToken, submitLabel, onSubmit }: SettingsFormProps) {
  const [showErrors, setShowErrors] = useState(false);
  const [checking, setChecking] = useState(false);
  /** What the network said about a token. It applies only while that token is in the field. */
  const [refusedToken, setRefusedToken] = useState<{ id: string; message: string } | null>(null);

  const errors: SettingsErrors = (showErrors && parseSettings(value).errors) || {};
  if (refusedToken && refusedToken.id === value.token.trim()) errors.token ??= refusedToken.message;
  const members = memberCount(value);
  const set = (change: Partial<SettingsInput>) => onChange({ ...value, ...change });

  const addMember = () => {
    flushSync(() => set({ members: [...value.members, ""] }));
    focusField(`member-${value.members.length}`);
  };
  const removeMember = (index: number) => {
    flushSync(() => set({ members: value.members.filter((_, i) => i !== index) }));
    focusField(`member-${Math.max(0, index - 1)}`);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const { settings, errors: found } = parseSettings(value);
    if (!settings) {
      setShowErrors(true);
      focusField(Object.keys(found)[0] as keyof SettingsErrors);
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
    focusField("token");
  };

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
            className={`${control} flex-1 tabular`}
          />
          <div className="relative w-32">
            <select
              aria-label={t.unitOf(label)}
              value={value[key].unit}
              onChange={(e) => set({ [key]: { ...value[key], unit: e.target.value as DurationUnit } })}
              className={`${control} w-full appearance-none pr-9`}
            >
              {Object.entries(t.units).map(([unit, name]) => (
                <option key={unit} value={unit}>
                  {name}
                </option>
              ))}
            </select>
            <Icon icon="chevronDown" size={16} className="pointer-events-none absolute top-4 right-3 text-text-2" />
          </div>
        </div>
      </Field>
    );
  };

  const ofMembers = members > 0 && <span className="text-label text-text-2">{t.ofMembers(members)}</span>;
  const isXlm = value.token === NATIVE_TOKEN;
  const tokenCode = fixedToken?.code ?? (isXlm ? XLM.code : null);

  return (
    <form noValidate onSubmit={(event) => void submit(event)}>
      <fieldset disabled={checking} className="flex min-w-0 flex-col gap-section">
        <Section title={t.members}>
          <p className="text-label text-text-2">{t.membersHint}</p>
          <ol className="flex flex-col gap-card-gap">
            {value.members.map((member, i) => (
              <li key={i} className="flex items-start gap-2">
                <TextField
                  id={idOf(`member-${i}`)}
                  label={t.member(i + 1)}
                  error={errors[`member-${i}`]}
                  value={member}
                  onChange={(e) => set({ members: value.members.map((m, j) => (j === i ? e.target.value : m)) })}
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  className="min-w-0 flex-1"
                />
                {value.members.length > MIN_MEMBERS && (
                  <button
                    type="button"
                    aria-label={t.removeMember(i + 1)}
                    onClick={() => removeMember(i)}
                    className="mt-7 inline-flex size-12 shrink-0 items-center justify-center rounded-md text-text-2 transition-colors duration-fast hover:bg-surface hover:text-text-1"
                  >
                    <Icon icon="close" />
                  </button>
                )}
              </li>
            ))}
          </ol>
          {value.members.length < MAX_MEMBERS && (
            <Button variant="secondary" icon="plus" onClick={addMember}>
              {t.addMember}
            </Button>
          )}
        </Section>

        <Section title={t.quorums} className="gap-5">
          <TextField
            id={idOf("threshold")}
            label={t.rows.threshold}
            hint={t.thresholdHint}
            error={errors.threshold}
            end={ofMembers}
            inputMode="numeric"
            autoComplete="off"
            value={value.threshold}
            onChange={(e) => set({ threshold: e.target.value })}
          />
          <TextField
            id={idOf("cancel_quorum")}
            label={t.rows.cancelQuorum}
            hint={t.cancelQuorumHint}
            error={errors.cancel_quorum}
            end={ofMembers}
            inputMode="numeric"
            autoComplete="off"
            value={value.cancel_quorum}
            onChange={(e) => set({ cancel_quorum: e.target.value })}
          />
        </Section>

        <Section title={t.spending} className="gap-5">
          {fixedToken ? (
            <div className="flex flex-col gap-1">
              <p className="text-label text-text-2">{t.token}</p>
              <p className="text-body text-text-1">{fixedToken.code}</p>
              <p className="font-mono text-caption break-all text-text-2">{fixedToken.id}</p>
            </div>
          ) : (
            <>
              <SegmentedControl
                label={t.token}
                value={isXlm ? "xlm" : "other"}
                onValueChange={(choice) => set({ token: choice === "xlm" ? NATIVE_TOKEN : "" })}
                options={[
                  { value: "xlm", label: t.tokenXlm },
                  { value: "other", label: t.tokenOther },
                ]}
                disabled={checking}
              />
              {!isXlm && (
                <TextField
                  id={idOf("token")}
                  label={t.tokenId}
                  hint={t.tokenIdHint}
                  error={errors.token}
                  value={value.token}
                  onChange={(e) => {
                    setRefusedToken(null);
                    set({ token: e.target.value });
                  }}
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                />
              )}
            </>
          )}
          <p className="text-label text-text-2">{t.tokenFixed}</p>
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
        </Section>

        <Section title={t.times} className="gap-5">
          {duration("voting_window", t.rows.voting, t.votingHint)}
          {duration("reveal_window", t.rows.reveal, t.revealHint)}
          {duration("execution_delay", t.rows.delay, t.delayHint)}
          {duration("expiry", t.rows.expiry, t.expiryHint)}
        </Section>

        <Button type="submit" loading={checking} loadingLabel={treasuryCopy.create.checking}>
          {submitLabel}
        </Button>
      </fieldset>
    </form>
  );
}

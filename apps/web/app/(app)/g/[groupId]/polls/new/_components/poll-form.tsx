"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  AddCard,
  AppBar,
  Button,
  Card,
  Icon,
  Screen,
  SegmentedControl,
  ShellHeader,
  SmallGroupWarning,
  Switch,
  TextArea,
  TextField,
  notify,
  type IconName,
} from "@/components";
import { useNavigate } from "@/components/link";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { PollNotOpenedError, repo, SmallGroupError, type Group, type PollKind } from "@/lib/data";
import { formatWhen } from "@/lib/format";
import { isSmallGroup, MAX_POLL_OPTIONS } from "@/lib/poll";
import { dropDraft, keepDraft, readDraft } from "../../../../../_shell/drafts";
import { PageActions } from "../../../../../_shell/page-actions";
import { PrivacyBanner } from "../../../../../_shell/privacy-banner";
import { InviteSheet } from "../../../_components/invite-sheet";
import { PollPreview } from "./poll-preview";
import { ReviewSheet } from "./review-sheet";
import {
  DEFAULT_PRESET,
  MAX_OPEN_MS,
  MIN_OPEN_MS,
  fromLocalInputValue,
  presetClosesAt,
  toLocalInputValue,
  validateClosing,
  type ClosingPreset,
} from "./closing";

const t = copy.newPoll;
const FORM_ID = "new-poll-form";
const QUESTION_ID = "poll-question";
const CLOSES_ID = "poll-closes-at";
const OPTIONS_ERROR_ID = "poll-options-error";
const OPTIONS_COUNT_ID = "poll-options-count";
const QUESTION_MAX = 140;
const OPTION_MAX = 60;
const MIN_OPTIONS = 2;

const EXIT_MS = 140;

// Same look as the shared TextField control; options need a compact row with an inline
// remove button, which TextField's label-above shell doesn't allow.
const optionInput =
  "h-12 w-full min-w-0 flex-1 rounded-sm border border-border-control bg-surface px-3 text-[1rem] text-text-1 " +
  "placeholder:text-text-3 transition-[border-color] duration-fast hover:border-text-3 aria-invalid:border-danger " +
  "disabled:cursor-not-allowed disabled:border-border disabled:bg-surface-tint disabled:text-text-3 lg:h-11";

const KIND_OPTIONS: { value: PollKind; label: string; icon: IconName }[] = [
  { value: "single", label: copy.poll.kindSingle, icon: "list" },
  { value: "yesno", label: copy.poll.kindYesNo, icon: "approve" },
  { value: "rating", label: copy.poll.kindRating, icon: "rating" },
];

const PRESET_OPTIONS: { value: ClosingPreset; label: string }[] = [
  { value: "1d", label: t.preset1d },
  { value: "3d", label: t.preset3d },
  { value: "1w", label: t.preset1w },
  { value: "custom", label: t.presetCustom },
];

interface OptionDraft {
  key: number;
  label: string;
}

interface PollDraft {
  kind: PollKind;
  title: string;
  options: OptionDraft[];
  preset: ClosingPreset;
  custom: string;
  hideLiveTally: boolean;
}
const EMPTY: PollDraft = {
  kind: "single",
  title: "",
  options: [
    { key: 1, label: "" },
    { key: 2, label: "" },
  ],
  preset: DEFAULT_PRESET,
  custom: "",
  hideLiveTally: true,
};

function closesAtFor(preset: ClosingPreset, custom: string, now: number): number | null {
  return preset === "custom" ? fromLocalInputValue(custom) : presetClosesAt(preset, now);
}

/** L5 form. Rendered only for admins, after the group has loaded (so Date.now() is client-only). */
export function PollForm({ group, backHref }: { group: Group; backHref: string }) {
  const navigate = useNavigate();
  // "now" is a snapshot so render stays pure; refreshed whenever we validate.
  const [now, setNow] = useState(() => Date.now());
  const draftKey = `poll:${group.id}`;
  const [start] = useState(() => readDraft<PollDraft>(draftKey) ?? EMPTY);
  const [kind, setKind] = useState(start.kind);
  const [title, setTitle] = useState(start.title);
  const [options, setOptions] = useState(start.options);
  const nextKey = useRef(Math.max(...start.options.map((o) => o.key)) + 1);
  const [preset, setPreset] = useState(start.preset);
  const [custom, setCustom] = useState(start.custom);
  const [hideLiveTally, setHideLiveTally] = useState(start.hideLiveTally);
  const [showErrors, setShowErrors] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [openFailed, setOpenFailed] = useState(false);
  // The option that fades out. It leaves the list after that.
  const [leaving, setLeaving] = useState<number | null>(null);
  // True from "Open poll" until we navigate away (or it fails and the admin can try again).
  const [opening, setOpening] = useState(false);
  // Set when the server says the group shrank below min_members since this screen loaded.
  const [serverBlock, setServerBlock] = useState<{ memberCount: number; minMembers: number } | null>(null);

  const inputs = useRef(new Map<number, HTMLInputElement>());
  const focusAfterRender = useRef<number | null>(null);

  useEffect(() => {
    if (focusAfterRender.current === null) return;
    inputs.current.get(focusAfterRender.current)?.focus();
    focusAfterRender.current = null;
  }, [options]);

  const sent = useRef(false);
  useEffect(() => {
    if (!sent.current) keepDraft(draftKey, { kind, title, options, preset, custom, hideLiveTally } satisfies PollDraft);
  }, [draftKey, kind, title, options, preset, custom, hideLiveTally]);

  const memberCount = serverBlock?.memberCount ?? group.memberCount;
  const minMembers = serverBlock?.minMembers ?? group.minMembers;
  const blocked = memberCount < minMembers;

  // ---- derived validation -------------------------------------------------
  const closesAt = closesAtFor(preset, custom, now);
  const closingError = validateClosing(closesAt, now);
  const filled = options.map((o) => o.label.trim()).filter(Boolean);
  const norm = (l: string) => l.trim().toLocaleLowerCase("en-PH");
  const seen = new Map<string, number>();
  for (const l of filled) seen.set(norm(l), (seen.get(norm(l)) ?? 0) + 1);
  const isDuplicate = (l: string) => !!l.trim() && (seen.get(norm(l)) ?? 0) > 1;
  const hasDuplicate = filled.some(isDuplicate);
  const optionsError =
    kind !== "single" ? null : filled.length < MIN_OPTIONS ? t.optionsRequired : hasDuplicate ? t.optionsDuplicate : null;
  const titleError = title.trim() ? null : t.questionRequired;
  const closingErrorText = closingError === "too-soon" ? t.closingTooSoon : closingError === "too-far" ? t.closingTooFar : null;

  // ---- options ------------------------------------------------------------
  const addOption = () => {
    if (options.length >= MAX_POLL_OPTIONS) return;
    const key = nextKey.current++;
    focusAfterRender.current = key;
    setOptions((prev) => [...prev, { key, label: "" }]);
  };

  const removeOption = (index: number) => {
    const { key } = options[index]!;
    // Keep focus on a neighbour instead of dropping it to <body>.
    const neighbour = options[index - 1] ?? options[index + 1];
    setLeaving(key);
    window.setTimeout(() => {
      focusAfterRender.current = neighbour?.key ?? null;
      setLeaving(null);
      setOptions((prev) => (prev.length > MIN_OPTIONS ? prev.filter((o) => o.key !== key) : prev));
    }, EXIT_MS);
  };

  /** Enter goes to the next option, or adds one after the last. It never sends the form. */
  const onOptionKeyDown = (e: KeyboardEvent, index: number) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    e.preventDefault();
    const next = options[index + 1];
    if (next) inputs.current.get(next.key)?.focus();
    else if (options[index]!.label.trim()) addOption();
  };

  const setOptionLabel = (key: number, label: string) =>
    setOptions((prev) => prev.map((o) => (o.key === key ? { ...o, label } : o)));

  // ---- closing ------------------------------------------------------------
  const pickPreset = (next: ClosingPreset) => {
    const fresh = Date.now();
    setNow(fresh);
    // Seed the picker with what the previous preset meant, so "Custom" starts somewhere sensible.
    if (next === "custom" && !custom) {
      setCustom(toLocalInputValue(closesAtFor(preset, custom, fresh) ?? presetClosesAt(DEFAULT_PRESET, fresh)));
    }
    setPreset(next);
  };

  // ---- submit -------------------------------------------------------------
  /** Runs from the review sheet, which closes when this returns and stays open when it throws. */
  const openPoll = async () => {
    if (closesAt === null || opening) return;
    setOpening(true);
    setOpenFailed(false);
    const done = () => {
      sent.current = true;
      dropDraft(draftKey);
      navigate(backHref, { replace: true });
    };
    try {
      // With NEXT_PUBLIC_DATA=supabase this signs `create_poll` with the per-group admin key and
      // sends it via `submit-admin-tx` (lib/data/supabase.ts). The contract freezes the root +
      // size and rejects when size < min_members (→ SmallGroupError).
      await repo.createPoll({
        groupId: group.id,
        title: title.trim(),
        kind,
        optionLabels: kind === "single" ? filled : undefined,
        closesAt: new Date(closesAt).toISOString(),
        hideLiveTally,
      });
      // P6: it comes back as a draft ("Opening…") and opens once it lands; L3 shows that row.
      notify(t.openingToast);
      done();
    } catch (err) {
      if (err instanceof SmallGroupError) {
        // Back to the form in its blocked state; the card explains why.
        window.scrollTo(0, 0);
        setOpening(false);
        setServerBlock({ memberCount: err.memberCount, minMembers: err.minMembers });
        return;
      }
      // createPoll may reject AFTER saving the poll as a "Didn't open" draft. Sending again from
      // here would make a second poll, so hand over to L3's "Try again" row when that happened.
      if (err instanceof PollNotOpenedError) {
        notify.error(t.didntOpen);
        done();
        return;
      }
      setOpening(false);
      setOpenFailed(true);
      throw err;
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (blocked) return;
    const fresh = Date.now();
    setNow(fresh);
    const freshClosingError = validateClosing(closesAtFor(preset, custom, fresh), fresh);
    if (titleError || optionsError || freshClosingError) {
      setShowErrors(true);
      // Of two equal options the last one is the one to change.
      const badOption = hasDuplicate ? options.findLast((o) => isDuplicate(o.label)) : options.find((o) => !o.label.trim());
      const field = titleError
        ? document.getElementById(QUESTION_ID)
        : optionsError
          ? inputs.current.get(badOption!.key)
          : document.getElementById(CLOSES_ID);
      field?.focus();
      // In the middle, so that the error text beside the field shows too.
      field?.scrollIntoView({ block: "center" });
      return;
    }
    setReviewOpen(true);
  };

  const showSmallWarning = !blocked && isSmallGroup(memberCount);

  return (
    <>
      <AppBar title={t.heading(group.name)} backHref={backHref} backLabel={group.name} settings />
      <Screen
        withFooter={!blocked}
        width="full"
        header={<ShellHeader back={{ href: backHref, label: group.name }} title={t.heading(group.name)} />}
        rail={
          !blocked && (
            <PollPreview
              kind={kind}
              title={title}
              optionLabels={options.map((o) => o.label)}
              closesAt={closingError ? null : closesAt}
              now={now}
            />
          )
        }
        railFrom="lg"
        railLabel={t.previewTitle}
      >
        <div className="flex flex-col gap-4 empty:hidden">
          {blocked ? (
            <SmallGroupWarning
              variant="blocking"
              memberCount={memberCount}
              minMembers={minMembers}
              action={
                <InviteSheet
                  groupId={group.id}
                  groupName={group.name}
                  trigger={
                    <Button icon="invite" className="lg:w-auto lg:self-start">
                      {copy.group.invite}
                    </Button>
                  }
                />
              }
            />
          ) : (
            <PrivacyBanner>{copy.anonymity.bannerCreatePoll}</PrivacyBanner>
          )}
          {showSmallWarning && <SmallGroupWarning />}
        </div>

        <form id={FORM_ID} noValidate onSubmit={onSubmit}>
          {/* A disabled fieldset disables every native control inside it in one place. */}
          <fieldset disabled={blocked} className="flex min-w-0 flex-col gap-6">
            <legend className="sr-only">{t.title}</legend>

            <div className="flex flex-col gap-2">
              <span aria-hidden className="text-label text-text-2">
                {t.kindLabel}
              </span>
              <SegmentedControl label={t.kindLabel} value={kind} onValueChange={setKind} options={KIND_OPTIONS} disabled={blocked} />
            </div>

            <TextArea
              id={QUESTION_ID}
              label={t.question}
              placeholder={t.questionPlaceholder}
              rows={2}
              maxLength={QUESTION_MAX}
              counter={`${title.length}/${QUESTION_MAX}`}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              error={showErrors ? titleError : undefined}
              required
            />

            {kind === "single" ? (
              <div role="group" aria-labelledby="poll-options-label" className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between gap-3">
                  <span id="poll-options-label" className="text-label text-text-2">
                    {t.options}
                  </span>
                  <span id={OPTIONS_COUNT_ID} aria-live="polite" className="text-caption text-text-3 tabular">
                    {t.optionCount(options.length, MAX_POLL_OPTIONS)}
                  </span>
                </div>
                {showErrors && optionsError && (
                  <p id={OPTIONS_ERROR_ID} role="alert" className="text-caption text-danger">
                    {optionsError}
                  </p>
                )}
                <ol className="flex flex-col gap-2">
                  {options.map((o, i) => {
                    const invalid =
                      showErrors && !!optionsError && (hasDuplicate ? isDuplicate(o.label) : !o.label.trim());
                    return (
                      <li
                        key={o.key}
                        className={cn(
                          "flex items-center gap-2 transition-[opacity,translate]",
                          // The two options of a new form are there from the start and do not move.
                          o.key > MIN_OPTIONS && "starting:-translate-y-1 starting:opacity-0",
                          leaving === o.key ? "opacity-0 duration-exit ease-exit" : "duration-appear ease-appear",
                        )}
                      >
                        <input
                          ref={(el) => {
                            if (el) inputs.current.set(o.key, el);
                            else inputs.current.delete(o.key);
                          }}
                          aria-label={t.optionLabel(i + 1)}
                          placeholder={t.optionPlaceholder(i + 1)}
                          maxLength={OPTION_MAX}
                          value={o.label}
                          onChange={(e) => setOptionLabel(o.key, e.target.value)}
                          onKeyDown={(e) => onOptionKeyDown(e, i)}
                          enterKeyHint="next"
                          autoComplete="off"
                          aria-invalid={invalid || undefined}
                          aria-describedby={showErrors && optionsError ? OPTIONS_ERROR_ID : OPTIONS_COUNT_ID}
                          className={optionInput}
                        />
                        {options.length > MIN_OPTIONS && (
                          <button
                            type="button"
                            aria-label={t.removeOption(i + 1)}
                            onClick={() => removeOption(i)}
                            className="inline-flex size-12 shrink-0 items-center justify-center rounded-md text-text-2 pressable hover:bg-surface hover:text-text-1 disabled:opacity-40 lg:size-11"
                          >
                            <Icon icon="close" />
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ol>
                {!blocked && options.length < MAX_POLL_OPTIONS && <AddCard onClick={addOption}>{t.addOption}</AddCard>}
              </div>
            ) : (
              <Card className="flex items-start gap-3">
                <Icon icon="poll" className="mt-0.5 shrink-0 text-text-2" />
                <p className="text-label text-text-2">{kind === "yesno" ? t.yesNoPreview : t.ratingPreview}</p>
              </Card>
            )}

            <div className="flex flex-col gap-3">
              <span aria-hidden className="text-label text-text-2">
                {t.closing}
              </span>
              <SegmentedControl
                label={t.closingPresets}
                value={preset}
                onValueChange={pickPreset}
                options={PRESET_OPTIONS}
                disabled={blocked}
              />
              {preset === "custom" && (
                <TextField
                  id={CLOSES_ID}
                  type="datetime-local"
                  label={t.customLabel}
                  value={custom}
                  min={toLocalInputValue(now + MIN_OPEN_MS)}
                  max={toLocalInputValue(now + MAX_OPEN_MS)}
                  onChange={(e) => setCustom(e.target.value)}
                  hint={t.customHint}
                  // An empty field is an error only after a try to open the poll.
                  error={showErrors || closesAt !== null ? closingErrorText : undefined}
                />
              )}
              <p aria-live="polite" className="flex items-center gap-2 text-label text-text-1 empty:hidden">
                {closesAt !== null && !closingError && (
                  <>
                    <Icon icon="closing" className="shrink-0 text-text-2" />
                    {t.closesPreview(formatWhen(closesAt, now))}
                  </>
                )}
              </p>
            </div>

            <Switch
              checked={hideLiveTally}
              onCheckedChange={setHideLiveTally}
              label={copy.poll.hideResults}
              description={hideLiveTally ? copy.poll.hideResultsHelp : t.liveResultsHelp}
              disabled={blocked}
            />
          </fieldset>
        </form>

        {!blocked && (
          <PageActions>
            <Button icon="openPoll" type="submit" form={FORM_ID} loading={opening && !reviewOpen}>
              {t.openCta}
            </Button>
          </PageActions>
        )}
      </Screen>

      <ReviewSheet
        open={reviewOpen}
        onOpenChange={(next) => {
          setReviewOpen(next);
          setOpenFailed(false);
        }}
        error={openFailed && t.failed}
        onConfirm={openPoll}
        review={{
          kind,
          title: title.trim(),
          optionLabels: filled,
          closesAt: closesAt !== null ? formatWhen(closesAt, now) : "",
          memberCount,
          hideLiveTally,
        }}
      />
    </>
  );
}

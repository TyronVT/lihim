"use client";

import { AnonymityBanner, OptionGroup, Panel, RatingRow } from "@/components";
import { copy } from "@/lib/copy";
import type { PollKind, PollOption } from "@/lib/data";
import { cn } from "@/lib/cn";
import { ClosingTime } from "../../../../../_shell/meta";

const t = copy.newPoll;
const noop = () => {};

/**
 * L5 "What members will see" (spec §6 PollPreview, R7 on desktop): the L6 header and the real
 * L6 answer components, updated as the admin types. The answer controls are `inert` (no focus,
 * no clicks, out of the accessibility tree); an sr-only list reads the options instead.
 * Rendered at ≥ lg only, beside the form.
 */
export function PollPreview({
  kind,
  title,
  optionLabels,
  closesAt,
  now,
}: {
  kind: PollKind;
  title: string;
  /** Every option field, in order, empty ones included (shown as "Option n"). */
  optionLabels: string[];
  /** null while the custom time is empty or invalid. */
  closesAt: number | null;
  now: number;
}) {
  const question = title.trim();
  const options: PollOption[] =
    kind === "yesno"
      ? [
          { value: 0, label: copy.vote.yes },
          { value: 1, label: copy.vote.no },
        ]
      : optionLabels
          .map((label, i) => ({ value: i, label: label.trim() || t.previewOption(i + 1) }))
          // Members never get an empty option. The first two show where the text goes.
          .filter((_, i) => i < 2 || !!optionLabels[i]!.trim());

  return (
    <Panel title={t.previewTitle}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <p className={cn("text-title wrap-anywhere", question ? "text-text-1" : "text-text-3")}>{question || t.questionPlaceholder}</p>
          {closesAt !== null && (
            <p className="text-caption text-text-2">
              <ClosingTime poll={{ status: "open", closesAt: new Date(closesAt).toISOString() }} now={now} />
            </p>
          )}
        </div>
        <AnonymityBanner>{copy.anonymity.bannerVote}</AnonymityBanner>
        <div inert aria-hidden>
          {kind === "rating" ? (
            <RatingRow value={null} onSelect={noop} label={question || t.question} />
          ) : (
            <OptionGroup options={options} value={null} onSelect={noop} label={question || t.question} />
          )}
        </div>
        {kind === "rating" ? (
          <p className="sr-only">{t.ratingPreview}</p>
        ) : (
          <ol className="sr-only" aria-label={t.options}>
            {options.map((o) => (
              <li key={o.value}>{o.label}</li>
            ))}
          </ol>
        )}
      </div>
    </Panel>
  );
}

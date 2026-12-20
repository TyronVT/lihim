"use client";

import { ConfirmSheet, SummaryList } from "@/components";
import { copy } from "@/lib/copy";
import type { PollKind } from "@/lib/data";

const t = copy.newPoll;

export interface PollReview {
  kind: PollKind;
  title: string;
  /** Single choice: the filled option labels, in order. */
  optionLabels: string[];
  /** Already formatted ("Mon, Oct 26, 6:00 PM"). */
  closesAt: string;
  memberCount: number;
  hideLiveTally: boolean;
}

/**
 * R7 "Check before opening", at every width: nobody can change or close a poll after it opens, so
 * the admin sees exactly what members will get before it's sent. "Change" just closes the sheet.
 */
export function ReviewSheet({
  open,
  onOpenChange,
  review,
  error,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  review: PollReview;
  error: string | false;
  /** Throws when the poll did not open: the sheet stays and shows `error`. */
  onConfirm: () => Promise<void>;
}) {
  return (
    <ConfirmSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t.reviewTitle}
      body={t.reviewBody}
      error={error}
      confirmLabel={t.openCta}
      confirmIcon="openPoll"
      busyLabel={t.opening}
      cancelLabel={t.reviewEdit}
      cancelIcon="edit"
      onConfirm={onConfirm}
    >
      <div className="flex flex-col gap-2">
        <p className="text-heading wrap-anywhere text-text-1">{review.title}</p>
        {review.kind === "single" ? (
          <ol aria-label={t.options} className="flex list-decimal flex-col gap-1 pl-5 text-body text-text-1 marker:text-text-3">
            {review.optionLabels.map((label, i) => (
              <li key={i} className="wrap-anywhere">
                {label}
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-body text-text-2">{review.kind === "yesno" ? t.yesNoPreview : t.ratingPreview}</p>
        )}
      </div>
      <SummaryList
        items={[
          { label: t.reviewCloses, value: review.closesAt },
          { label: t.reviewResults, value: review.hideLiveTally ? t.reviewHidden : t.reviewLive },
        ]}
      />
      <p className="text-label text-text-2 tabular">{t.frozenNote(review.memberCount)}</p>
    </ConfirmSheet>
  );
}

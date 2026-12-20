import { Icon } from "@/components";
import { explorerUrl } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import type { TxState } from "@/lib/treasury/use-tx";
import { Point } from "./point";

const t = treasuryCopy.tx;
const { errors } = treasuryCopy;

export function ExplorerLink({ hash }: { hash: string }) {
  return (
    <a
      href={explorerUrl.transaction(hash)}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-12 items-center gap-1.5 self-start text-label text-text-1 underline underline-offset-4 pressable-row lg:min-h-11"
    >
      {t.viewTransaction}
      <Icon icon="external" size={16} />
    </a>
  );
}

type Failed = Extract<TxState, { status: "failed" }>;

/** The member did this on purpose, so it is not an error. */
export const wasDeclined = (state: TxState): boolean => state.status === "failed" && state.message === errors.declined;

export function failedTitle(state: Failed): string {
  if (state.uncertain) return t.uncertainTitle;
  if (state.failedOnChain) return t.failedOnChainTitle;
  return state.message === errors.notAccepted ? t.notThroughTitle : t.failedTitle;
}

/**
 * What happened to a transaction, in words, for the card or the footer with the button that sends
 * it. Above a pinned button or below any other, so that the button does not move under the finger.
 */
export function TxNotice({ state, done = t.done }: { state: TxState; done?: string }) {
  switch (state.status) {
    case "idle":
      return null;
    case "pending":
      return (
        <p role="status" className="animate-fade-in text-label text-text-1">
          {t.pending}
        </p>
      );
    case "checking":
      return (
        <Point role="status" tone="busy" title={t.checkingTitle} action={<ExplorerLink hash={state.hash} />}>
          {t.checking}
        </Point>
      );
    case "done":
      return <Point role="status" tone="success" title={done} action={<ExplorerLink hash={state.hash} />} />;
    case "failed":
      return wasDeclined(state) ? (
        <Point role="status" title={t.declinedTitle}>
          {t.declinedBody}
        </Point>
      ) : (
        <Point role="alert" tone={state.uncertain ? "warning" : "danger"} title={failedTitle(state)}>
          {state.message}
        </Point>
      );
  }
}

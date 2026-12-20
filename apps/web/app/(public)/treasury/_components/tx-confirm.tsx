"use client";

import { useEffect, useEffectEvent, type ReactNode } from "react";
import { ConfirmSheet, type IconName, type SummaryItem } from "@/components";
import { cn } from "@/lib/cn";
import { treasuryCopy } from "@/lib/treasury/copy";
import type { Tx } from "@/lib/treasury/use-tx";
import { failedTitle, wasDeclined } from "./tx-notice";

const t = treasuryCopy.tx;

export interface TxConfirmProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tx: Pick<Tx, "state" | "reset">;
  title: string;
  body?: ReactNode;
  summary?: SummaryItem[];
  /** Warnings, and more of what the member signs. */
  children?: ReactNode;
  confirmLabel: string;
  confirmIcon: IconName;
  cancelLabel?: string;
  destructive?: boolean;
  /** Sends it. Resolves to undefined if it was not sent; then the sheet stays and says why. */
  onConfirm: () => Promise<unknown>;
  /** Better words for a failure than the shared ones. */
  message?: string;
  /** Put the focus back, because the button that opened the sheet can be gone. */
  onClosed: () => void;
}

/**
 * The last question before a transaction. It stays open while the wallet signs and the network works,
 * and after a failure. When the result is not clear, it closes, and the page shows `TxNotice`.
 */
export function TxConfirm({ open, onOpenChange, tx: { state, reset }, children, onConfirm, onClosed, message, ...sheet }: TxConfirmProps) {
  const failed = state.status === "failed" && !wasDeclined(state);
  const checking = state.status === "checking";
  const close = useEffectEvent(() => onOpenChange(false));
  useEffect(() => {
    if (checking) close();
  }, [checking]);
  return (
    <ConfirmSheet
      {...sheet}
      open={open && !checking}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) reset();
      }}
      error={
        failed && (
          <>
            <span className="block font-semibold">{failedTitle(state)}</span>
            <span className="block font-normal text-text-2">{message ?? state.message}</span>
          </>
        )
      }
      busyLabel={t.pendingLabel}
      onCloseAutoFocus={onClosed}
      onConfirm={async () => {
        if (!(await onConfirm())) throw new Error("not sent");
      }}
    >
      {children}
      {/* On a phone always two lines high, so the buttons stay where they are when the words change. */}
      <p role="status" className={cn("min-h-10 text-label font-normal md:min-h-5", state.status === "pending" || wasDeclined(state) ? "text-text-1" : "text-text-2")}>
        {state.status === "pending" ? t.pending : wasDeclined(state) ? `${t.declinedTitle}. ${t.declinedBody}` : t.before}
      </p>
    </ConfirmSheet>
  );
}

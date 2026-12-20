import { Icon, Notice } from "@/components";
import { explorerUrl } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import type { TxState } from "@/lib/treasury/use-tx";

export function ExplorerLink({ hash }: { hash: string }) {
  return (
    <a
      href={explorerUrl.transaction(hash)}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-12 items-center gap-1 text-label text-text-1 underline underline-offset-4"
    >
      {treasuryCopy.tx.viewTransaction}
      <Icon icon="external" size={14} />
    </a>
  );
}

/** What happened to a transaction, in words. Put it next to the button that sends it. */
export function TxNotice({ state, done = treasuryCopy.tx.done }: { state: TxState; done?: string }) {
  switch (state.status) {
    case "idle":
      return null;
    case "pending":
      return (
        <p role="status" className="text-label text-text-2">
          {treasuryCopy.tx.pending}
        </p>
      );
    case "done":
      return <Notice tone="success" title={done} action={<ExplorerLink hash={state.hash} />} />;
    case "failed": {
      const { uncertainTitle, failedOnChainTitle, failedTitle } = treasuryCopy.tx;
      return (
        <Notice
          tone={state.uncertain ? "warning" : "danger"}
          title={state.uncertain ? uncertainTitle : state.failedOnChain ? failedOnChainTitle : failedTitle}
        >
          {state.message}
        </Notice>
      );
    }
  }
}

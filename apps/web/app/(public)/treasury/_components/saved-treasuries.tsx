"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { formatAmount } from "@lihim/treasury";
import { AddCard, Amount, Button, ConfirmSheet, EmptyState, Icon, ListRow, OverflowMenu, SkeletonList, TextField, notify } from "@/components";
import { Link } from "@/components/link";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { useQuery } from "@/lib/data/hooks";
import { truncateMiddle } from "@/lib/format";
import { loadTreasury } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import { errorMessage } from "@/lib/treasury/errors";
import { countOpenProposals, countSealed } from "@/lib/treasury/proposal-list";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { removeTreasury, renameTreasury, restoreTreasury, savedTreasuries, useSavedTreasuries, type SavedTreasury } from "@/lib/treasury/saved";
import { useWallet } from "@/lib/treasury/wallet";
import { Meta, MetaMark } from "./meta";

const c = treasuryCopy.start;
const noSubscribe = () => () => {};

/** The treasuries that this browser opened before. */
export function SavedTreasuries() {
  const list = useSavedTreasuries();
  // The list is empty until hydration, and an empty list must not show for a moment.
  const ready = useSyncExternalStore(noSubscribe, () => true, () => false);
  const root = useRef<HTMLDivElement>(null);
  if (!ready) return <SkeletonList />;
  return (
    <div ref={root} tabIndex={-1} className="outline-none">
      {list.length === 0 ? (
        <EmptyState
          illustration="group"
          title={c.emptyTitle}
          body={c.emptyBody}
          action={
            <Button asChild icon="plus">
              <Link href={treasuryRoutes.create}>{c.create}</Link>
            </Button>
          }
        />
      ) : (
        <>
          <ul className="grid gap-x-card-gap xl:grid-cols-2">
            {list.map((item) => (
              <Row key={item.id} item={item} focusList={() => root.current?.focus({ preventScroll: true })} />
            ))}
            <li className="flex pb-card-gap">
              <AddCard href={treasuryRoutes.create}>{c.create}</AddCard>
            </li>
          </ul>
          <p className="text-caption text-text-2">{c.savedNote}</p>
        </>
      )}
    </div>
  );
}

/** As long as the row needs to go (duration-exit). */
const EXIT_MS = 140;

/** Each row reads its own treasury, so one that fails does not stop the others. */
function Row({ item, focusList }: { item: SavedTreasury; focusList: () => void }) {
  const { id, name } = item;
  const query = useQuery(async () => {
    const { status, token } = await loadTreasury(id);
    const { open, atLeast, revealing } = await countOpenProposals(id, status.proposalCount);
    return { balance: formatAmount(status.balance), code: token.code, proposals: c.openProposals(open, atLeast), members: status.members, revealing };
  }, [id]);
  const { data } = query;
  const { address } = useWallet();
  // Apart from the first read, because the wallet can connect later.
  const { data: toReveal } = useQuery(
    async () => (data && address && data.members.includes(address) ? countSealed(id, data.revealing, address) : 0),
    [id, data, address],
  );
  const [renaming, setRenaming] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const shortId = truncateMiddle(id, 4, 4);

  const nameField = useRef<HTMLInputElement>(null);
  const rename = () => {
    renameTreasury(id, nameField.current!.value);
    setRenaming(false);
  };

  const remove = () => {
    setLeaving(true);
    setTimeout(() => {
      const index = savedTreasuries().findIndex((saved) => saved.id === id);
      removeTreasury(id);
      focusList(); // the menu that had it is gone
      notify.undo(c.removed(name || shortId), () => restoreTreasury(item, index));
    }, EXIT_MS);
  };

  return (
    <li
      className={cn(
        "grid grid-rows-[1fr] pb-card-gap transition-[grid-template-rows,padding,opacity] duration-exit ease-exit",
        leaving && "pb-0 opacity-0 max-xl:grid-rows-[0fr]",
      )}
    >
      <div
        className={cn(
          "flex min-h-0 min-w-0 items-center rounded-lg border border-border bg-surface pr-1 shadow-raised",
          leaving && "overflow-hidden",
        )}
      >
        <ListRow
          className="min-h-18 min-w-0 flex-1 self-stretch border-0 bg-transparent shadow-none"
          href={treasuryRoutes.home(id)}
          prefetch={false} // it would send the IDs of this list to the Lihim server
          trailing={null}
          title={name || <span className="font-mono text-label">{shortId}</span>}
          meta={
            query.status === "error" ? (
              <span className="inline-flex items-start gap-1">
                <Icon icon="alert" size={16} className="shrink-0 text-danger" />
                {errorMessage(query.error)}
              </span>
            ) : data ? (
              <Meta
                parts={[
                  toReveal ? <MetaMark icon="reveal">{treasuryCopy.reveal.waiting(toReveal)}</MetaMark> : null,
                  <Amount key="balance" value={data.balance} unit={data.code} />,
                  data.proposals,
                ]}
              />
            ) : (
              copy.common.loading
            )
          }
        />
        <OverflowMenu
          label={c.options(name || shortId)}
          items={[
            { label: c.rename, icon: "edit", onSelect: () => setRenaming(true) },
            { label: c.remove, icon: "close", onSelect: remove },
          ]}
        />
      </div>
      <ConfirmSheet open={renaming} onOpenChange={setRenaming} title={c.rename} confirmLabel={c.save} onConfirm={rename}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            rename();
          }}
        >
          <TextField ref={nameField} label={c.nameLabel} hint={c.nameHint} defaultValue={name} maxLength={40} autoComplete="off" />
        </form>
      </ConfirmSheet>
    </li>
  );
}

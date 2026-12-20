"use client";

import { useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { formatAmount } from "@lihim/treasury";
import { Button, ConfirmSheet, CountBadge, EmptyState, Icon, ListRow, OverflowMenu, Section, Sheet, SkeletonList, TextField } from "@/components";
import { copy } from "@/lib/copy";
import { useQuery } from "@/lib/data/hooks";
import { truncateMiddle } from "@/lib/format";
import { loadTreasury } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import { errorMessage } from "@/lib/treasury/errors";
import { countOpenProposals, countSealed } from "@/lib/treasury/proposal-list";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { removeTreasury, renameTreasury, useSavedTreasuries, type SavedTreasury } from "@/lib/treasury/saved";
import { useWallet } from "@/lib/treasury/wallet";

const c = treasuryCopy.start;
const noSubscribe = () => () => {};

const CreateLink = () => (
  <Button asChild icon="plus">
    <Link href={treasuryRoutes.create}>{c.create}</Link>
  </Button>
);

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
        <EmptyState illustration="group" title={c.emptyTitle} body={c.emptyBody} action={<CreateLink />} />
      ) : (
        <Section title={c.savedTitle}>
          <ul className="flex flex-col gap-card-gap">
            {list.map((item) => (
              <li key={item.id}>
                <Row item={item} focusList={() => root.current?.focus()} />
              </li>
            ))}
          </ul>
          <p className="text-caption text-text-2">{c.savedNote}</p>
          <CreateLink />
        </Section>
      )}
    </div>
  );
}

/** Each row reads its own treasury, so one that fails does not stop the others. */
function Row({ item: { id, name }, focusList }: { item: SavedTreasury; focusList: () => void }) {
  const query = useQuery(async () => {
    const { status, token } = await loadTreasury(id);
    const { open, atLeast, revealing } = await countOpenProposals(id, status.proposalCount);
    return { text: `${formatAmount(status.balance)} ${token.code} · ${c.openProposals(open, atLeast)}`, members: status.members, revealing };
  }, [id]);
  const { data } = query;
  const { address } = useWallet();
  // Apart from the first read, because the wallet can connect later.
  const { data: toReveal } = useQuery(
    async () => (data && address && data.members.includes(address) ? countSealed(id, data.revealing, address) : 0),
    [id, data, address],
  );
  const [sheet, setSheet] = useState<"rename" | "remove" | null>(null);
  const close = () => setSheet(null);
  const row = useRef<HTMLDivElement>(null);
  // The menu item that opened the sheet is gone. After a removal, so is the row.
  const returnFocus = () => (row.current ? row.current.querySelector("button")?.focus() : focusList());
  const shortId = truncateMiddle(id, 4, 4);

  const rename = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    renameTreasury(id, String(new FormData(event.currentTarget).get("name")));
    close();
  };

  return (
    <div ref={row} className="flex items-center gap-1">
      <ListRow
        className="min-w-0 flex-1"
        href={treasuryRoutes.home(id)}
        prefetch={false} // it would send the IDs of this list to the Lihim server
        title={name || shortId}
        status={
          (name || toReveal) && (
            <>
              {toReveal ? <CountBadge words count={toReveal} label={treasuryCopy.reveal.waiting(toReveal)} /> : null}
              {name && <span className="font-mono">{shortId}</span>}
            </>
          )
        }
        meta={
          query.status === "error" ? (
            <span className="inline-flex items-start gap-1 text-danger">
              <Icon icon="alert" size={14} className="mt-0.5 shrink-0" />
              {errorMessage(query.error)}
            </span>
          ) : (
            <span className="tabular">{data?.text ?? copy.common.loading}</span>
          )
        }
      />
      <OverflowMenu
        label={c.options(name || shortId)}
        items={[
          { label: c.rename, onSelect: () => setSheet("rename") },
          { label: c.remove, onSelect: () => setSheet("remove"), destructive: true },
        ]}
      />
      <Sheet open={sheet === "rename"} onOpenChange={close} onCloseAutoFocus={returnFocus} title={c.renameTitle}>
        <form onSubmit={rename} className="flex flex-col gap-4">
          <TextField name="name" label={c.nameLabel} hint={c.nameHint} defaultValue={name} maxLength={40} autoComplete="off" />
          <Button type="submit">{c.save}</Button>
        </form>
      </Sheet>
      <ConfirmSheet
        open={sheet === "remove"}
        onOpenChange={close}
        onCloseAutoFocus={returnFocus}
        title={c.removeTitle}
        body={c.removeBody}
        confirmLabel={c.remove}
        destructive
        onConfirm={() => removeTreasury(id)}
      />
    </div>
  );
}

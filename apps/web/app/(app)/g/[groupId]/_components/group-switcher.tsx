"use client";

import { useState } from "react";
import { Button, Icon, ListRow, Notice, Sheet, SkeletonList } from "@/components";
import { Link } from "@/components/link";
import { copy } from "@/lib/copy";
import { repo } from "@/lib/data";
import { useQuery } from "@/lib/data/hooks";
import { MEDIA, useMediaQuery } from "@/lib/media";
import { APP_HOME } from "@/lib/routes";
import { GroupMeta } from "../../../groups/_home/group-list";

/**
 * The L3 app-bar title: the current group's name, tappable to switch groups
 * (lihim-DESIGN.md → Layout: "A user in several groups gets a group switcher at the top of L3").
 * The list is read with the page, so the sheet opens at its full height. Not at ≥ lg, where the
 * sidebar has the list.
 */
export function GroupSwitcher({ groupId, groupName }: { groupId: string; groupName: string }) {
  const [open, setOpen] = useState(false);
  const desktop = useMediaQuery(MEDIA.lg);
  const groups = useQuery(() => (desktop ? Promise.resolve([]) : repo.listMyGroups()), [desktop]);
  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) groups.reload();
  };
  const close = () => setOpen(false);

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={copy.hub.switchTitle}
      trigger={
        <button
          type="button"
          aria-haspopup="dialog"
          className="-ml-2 inline-flex min-h-12 max-w-full items-center gap-1 rounded-md px-2 text-left text-heading text-text-1 pressable hover:bg-surface"
        >
          <span className="line-clamp-2 min-w-0 wrap-anywhere">{groupName}</span>
          <span className="sr-only">, {copy.home.switcherLabel}</span>
          <Icon icon="chevronDown" className="shrink-0 text-text-2" />
        </button>
      }
      footer={
        <Button icon="createGroup" asChild variant="secondary">
          <Link href="/groups/new" onClick={close}>
            {copy.group.create}
          </Link>
        </Button>
      }
    >
      {groups.status === "loading" ? (
        <SkeletonList count={3} />
      ) : groups.status === "error" ? (
        <Notice
          tone="danger"
          title={copy.errors.generic}
          action={
            <Button icon="retry" variant="secondary" onClick={groups.reload}>
              {copy.common.retry}
            </Button>
          }
        />
      ) : (
        <nav aria-label={copy.home.switcherLabel} className="flex flex-col gap-1">
          {/* Closing on click: navigating between /g/a and /g/b can keep this sheet mounted. */}
          <ul className="flex flex-col gap-card-gap" onClickCapture={close}>
            {groups.data.map((g) => {
              const current = g.id === groupId;
              return (
                <li key={g.id} aria-current={current ? "page" : undefined}>
                  <ListRow
                    href={current ? undefined : `/g/${encodeURIComponent(g.id)}`}
                    title={g.name}
                    meta={<GroupMeta group={g} />}
                    trailing={current ? <Icon icon="check" label={copy.hub.current} className="shrink-0" /> : undefined}
                    className={current ? "border-border-control bg-surface-raised" : undefined}
                  />
                </li>
              );
            })}
          </ul>
          <Link
            href={APP_HOME}
            onClick={close}
            className="flex min-h-12 items-center gap-3 rounded-md px-1 text-label text-text-2 pressable-row hover:text-text-1"
          >
            <Icon icon="groups" className="shrink-0" />
            <span className="flex-1">{copy.hub.allGroups}</span>
            <Icon icon="chevronRight" className="shrink-0 text-text-3" />
          </Link>
        </nav>
      )}
    </Sheet>
  );
}

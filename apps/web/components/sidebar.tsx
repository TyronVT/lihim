"use client";

import { usePathname } from "next/navigation";
import { useEffect, useId, useState, useSyncExternalStore, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { repo, type GroupSummary } from "@/lib/data";
import { useQuery } from "@/lib/data/hooks";
import { truncateMiddle } from "@/lib/format";
import { MEDIA, useMediaQuery } from "@/lib/media";
import { APP_HOME, INFO, LANDING } from "@/lib/routes";
import { signInHref, useSession } from "@/lib/session";
import { setSidebarSections, setSidebarSmall, useSidebarSections, useSidebarSmall, type SidebarArea } from "@/lib/sidebar";
import { treasuryCopy } from "@/lib/treasury/copy";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { useSavedTreasuries } from "@/lib/treasury/saved";
import { CountBadge } from "./badges";
import { Button } from "./button";
import { Icon, type IconName } from "./icons";
import { InfoLink } from "./info-link";
import { Link } from "./link";
import { Skeleton } from "./skeleton";
import { Lockup } from "./wordmark";

/** The words of an item. With only the icons, they are still its accessible name. */
const words = "in-data-[sidebar=small]:sr-only";
const wideOnly = "in-data-[sidebar=small]:hidden";
const smallOnly = "not-in-data-[sidebar=small]:hidden";

const row =
  "relative flex items-center gap-3 rounded-md px-3 text-text-2 pressable-row focus-visible:z-10 hover:bg-surface-raised hover:text-text-1 " +
  // The current one: a surface and a 2 px bar.
  "[&[aria-current]]:bg-surface [&[aria-current]]:text-text-1 [&[aria-current]]:before:absolute [&[aria-current]]:before:inset-y-2 " +
  "[&[aria-current]]:before:left-0 [&[aria-current]]:before:w-0.5 [&[aria-current]]:before:bg-accent";
const item = cn(row, "min-h-11 text-label");

export interface SidebarProps {
  currentGroupId?: string | null;
  groupsVersion?: number;
  /** In the treasury: the wallet, in the place of the name of the signed-in user. The two never show together. */
  wallet?: ReactNode;
}

/**
 * One sidebar for both products (≥ lg). Each has a section that opens and closes: "Polls", which
 * is anonymous, and "Treasury", which is not. The menu button makes it as narrow as its icons, and
 * this device remembers that. The groups are read only when their section is open, so a treasury
 * page does not ask for them.
 */
export function Sidebar({ currentGroupId = null, groupsVersion = 0, wallet }: SidebarProps) {
  const pathname = usePathname();
  const desktop = useMediaQuery(MEDIA.lg);
  const session = useSession();
  const signedIn = session.status === "signed-in";
  const small = useSidebarSmall();
  const area: SidebarArea = pathname.startsWith(treasuryRoutes.start) ? "treasury" : "polls";
  // From the first choice on, both stay as they are: a section must not close because the page changed.
  const open = useSidebarSections() ?? { polls: area === "polls", treasury: area === "treasury" };
  const current = pathname === "/settings" || pathname.startsWith(INFO) ? null : area;

  const section = (name: SidebarArea) => ({
    open: open[name],
    // Its own item has the mark, unless that item is out of view.
    current: current === name && (small || !open[name]),
    small,
    onPress: () => {
      setSidebarSections({ ...open, [name]: small || !open[name] });
      if (small) setSidebarSmall(false);
    },
  });

  return (
    <div className="flex h-dvh flex-col border-r border-border bg-bg">
      <nav aria-label={copy.shell.sidebarLabel} className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center gap-1 px-3 py-4">
          <button
            type="button"
            aria-expanded={!small}
            aria-label={copy.shell.sidebarToggle}
            title={small ? copy.shell.sidebarWide : copy.shell.sidebarSmall}
            onClick={() => setSidebarSmall(!small)}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-text-2 pressable hover:bg-surface-raised hover:text-text-1"
          >
            <Icon icon="menu" />
          </button>
          <Link
            href={signedIn ? APP_HOME : LANDING}
            aria-label={copy.shell.homeLink}
            className={cn("mr-auto inline-flex min-h-11 items-center rounded-md pressable-row", wideOnly)}
          >
            <Lockup markSize={28} />
          </Link>
          <InfoLink className={wideOnly} />
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto border-b border-border px-3 pb-4">
          <SidebarSection icon="poll" title={copy.shell.polls} note={copy.shell.pollsNote} {...section("polls")}>
            {session.status === "loading" || !desktop ? (
              <GroupsLoading />
            ) : session.status === "signed-in" ? (
              <>
                <SidebarGroups
                  userId={session.user.userId}
                  currentGroupId={currentGroupId}
                  pathname={pathname}
                  version={groupsVersion}
                  inTreasury={area === "treasury"}
                />
                <Link href="/groups/new" className={item} aria-current={pathname === "/groups/new" ? "page" : undefined}>
                  <Icon icon="createGroup" className="shrink-0" />
                  {copy.group.create}
                </Link>
              </>
            ) : (
              // It goes to the groups and never back to a treasury, so that the server does not see the two together.
              <Link href={signInHref(APP_HOME)} className={item}>
                <Icon icon="passkey" className="shrink-0" />
                {copy.shell.signIn}
              </Link>
            )}
          </SidebarSection>

          <SidebarSection icon="treasury" title={copy.shell.treasury} note={copy.shell.treasuryNote} {...section("treasury")}>
            <Link href={treasuryRoutes.start} className={item} aria-current={pathname === treasuryRoutes.start ? "page" : undefined}>
              <Icon icon="list" className="shrink-0" />
              {treasuryCopy.start.savedTitle}
            </Link>
            <SidebarTreasuries pathname={pathname} />
          </SidebarSection>
        </div>

        <div className={cn("flex flex-col gap-0.5 px-3 pt-3", !wallet && "pb-3", !signedIn && smallOnly)}>
          {signedIn && (
            <Link
              href="/settings"
              className={item}
              title={small ? copy.shell.settings : undefined}
              aria-current={pathname === "/settings" ? "page" : undefined}
            >
              <Icon icon="settings" className="shrink-0" />
              <span className={words}>{copy.shell.settings}</span>
            </Link>
          )}
          {!wallet && signedIn && session.user.displayName && (
            <p className={cn("truncate px-3 py-1 text-caption text-text-3", wideOnly)}>
              <span className="sr-only">{copy.shell.signedInAs(session.user.displayName)}</span>
              <span aria-hidden>{session.user.displayName}</span>
            </p>
          )}
          <InfoLink className={smallOnly} />
        </div>
      </nav>

      {wallet && (
        <div role="region" aria-label={treasuryCopy.area.barLabel} className={cn("flex flex-col gap-0.5 px-3 pt-0.5 pb-3", !signedIn && "not-in-data-[sidebar=small]:pt-3")}>
          <p title={small ? treasuryCopy.area.testnet : undefined} className="relative flex min-h-11 items-center gap-3 px-3 text-label text-text-2">
            <Icon icon="warning" className="shrink-0 text-warning" />
            <span className={words}>{treasuryCopy.area.testnet}</span>
          </p>
          {/* Not two times "Get a wallet" on a screen. It keeps its place, so that nothing above it moves. */}
          <div tabIndex={-1} className="outline-none [body:has([data-get-wallet])_&]:invisible">
            {wallet}
          </div>
        </div>
      )}
    </div>
  );
}

interface SidebarSectionProps {
  icon: IconName;
  title: string;
  note: string;
  open: boolean;
  current: boolean;
  small: boolean;
  onPress: () => void;
  children: ReactNode;
}

function SidebarSection({ icon, title, note, open, current, small, onPress, children }: SidebarSectionProps) {
  const id = useId();
  // Its content is read the first time that it opens.
  const [seen, setSeen] = useState(open);
  if (open && !seen) setSeen(true);
  return (
    <section className="not-first:border-t not-first:border-border not-first:pt-2">
      <h2>
        <button
          type="button"
          aria-expanded={open && !small}
          aria-controls={id}
          aria-current={current ? "true" : undefined}
          title={small ? title : undefined}
          onClick={onPress}
          className={cn(row, "min-h-13 w-full text-left text-text-1 in-data-[sidebar=small]:min-h-11")}
        >
          <Icon icon={icon} className="shrink-0" />
          <span className={cn("flex min-w-0 flex-1 flex-col", words)}>
            <span className="text-label font-semibold">{title}</span>{" "}
            <span className="text-caption text-text-3">{note}</span>
          </span>
          <Icon
            icon="chevronDown"
            size={16}
            className={cn(
              "shrink-0 text-text-3 transition-transform",
              open ? "duration-appear ease-appear" : "-rotate-90 duration-exit ease-exit",
              wideOnly,
            )}
          />
        </button>
      </h2>
      <div
        id={id}
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows]",
          open ? "grid-rows-[1fr] duration-appear ease-appear" : "grid-rows-[0fr] duration-exit ease-exit",
          wideOnly,
        )}
      >
        {/* The space around the items keeps their focus rings in view. */}
        <div className="-mx-1 flex min-h-0 flex-col gap-0.5 overflow-hidden px-1">
          {seen && <div className="flex flex-col gap-0.5 py-1">{children}</div>}
        </div>
      </div>
    </section>
  );
}

/** A group or a treasury: its name lines up with the name of the section. */
function Place({ href, current, exact, mono, prefetch, children }: { href: string; current: boolean; exact: boolean; mono?: boolean; prefetch?: false; children: ReactNode }) {
  return (
    <li>
      <Link
        href={href}
        prefetch={prefetch}
        // "page" on its home itself; "true" while on one of its child pages (members, a poll, a proposal…).
        aria-current={exact ? "page" : current ? "true" : undefined}
        className={cn(item, "pl-11", mono && "font-mono text-mono")}
      >
        {children}
      </Link>
    </li>
  );
}

const placeName = "line-clamp-2 min-w-0 flex-1 py-1 wrap-anywhere";

function GroupsLoading() {
  return (
    <div role="status" className="flex flex-col gap-0.5">
      <span className="sr-only">{copy.common.loading}</span>
      {[0, 1].map((i) => (
        <div key={i} className="flex h-11 items-center pr-3 pl-11">
          <Skeleton className="h-5 flex-1 rounded-sm" />
        </div>
      ))}
    </div>
  );
}

/** The last list, for the sidebar of the other area: no loading again, and a treasury page does not ask for it again. */
let known: { userId: string; groups: GroupSummary[] } | null = null;

interface SidebarGroupsProps {
  userId: string;
  currentGroupId: string | null;
  pathname: string;
  version: number;
  inTreasury: boolean;
}

function SidebarGroups({ userId, currentGroupId, pathname, version, inTreasury }: SidebarGroupsProps) {
  const query = useQuery(async () => {
    if (inTreasury && known?.userId === userId) return known.groups;
    const groups = await repo.listMyGroups();
    known = { userId, groups };
    return groups;
  }, [version, userId]);
  const { reload } = query;
  const groups = query.data ?? (known?.userId === userId ? known.groups : undefined);
  // A group we don't list yet (just created or joined): re-read once.
  const missing = query.status === "success" && currentGroupId !== null && !query.data.some((g) => g.id === currentGroupId);
  useEffect(() => {
    if (missing) reload();
  }, [missing, reload]);

  if (!groups)
    return query.status === "error" ? (
      <div className="flex flex-col py-1 pr-3 pl-11">
        <p className="text-caption text-text-2">{copy.shell.groupsFailed}</p>
        <Button variant="ghost" block={false} icon="retry" className="self-start px-0 text-label" onClick={reload}>
          {copy.common.retry}
        </Button>
      </div>
    ) : (
      <GroupsLoading />
    );
  if (groups.length === 0) return <p className="py-2 pr-3 pl-11 text-caption text-text-3">{copy.shell.noGroups}</p>;

  return (
    <ul aria-label={copy.shell.yourGroups} className="flex flex-col gap-0.5">
      {groups.map(({ id, name, openPollsCount }) => (
        <Place key={id} href={`/g/${encodeURIComponent(id)}`} current={id === currentGroupId} exact={pathname === `/g/${id}`}>
          <span className={placeName}>{name}</span>
          {openPollsCount > 0 && <CountBadge count={openPollsCount} label={copy.shell.openPollsBadge(openPollsCount)} />}
        </Place>
      ))}
    </ul>
  );
}

/** More than this are one press away, on "Your treasuries". */
const TREASURIES = 6;
const noSubscribe = () => () => {};

function SidebarTreasuries({ pathname }: { pathname: string }) {
  // The list has the newest first. By name, a press does not move what is under the pointer.
  const list = useSavedTreasuries()
    .slice(0, TREASURIES)
    .map(({ id, name }) => ({ id, name, label: name || truncateMiddle(id, 4, 4) }))
    .sort((a, b) => a.label.localeCompare(b.label));
  // The list is empty until hydration, and "Create a treasury" must not move when it comes.
  const ready = useSyncExternalStore(noSubscribe, () => true, () => false);
  if (!ready) return null;
  return (
    <>
      {list.length > 0 && (
        <ul className="flex flex-col gap-0.5">
          {list.map(({ id, name, label }) => {
            const home = treasuryRoutes.home(id);
            return (
              <Place
                key={id}
                href={home}
                prefetch={false} // it would send the IDs of this list to the Lihim server
                current={pathname.startsWith(`${home}/`)}
                exact={pathname === home}
                mono={!name}
              >
                <span className={placeName}>{label}</span>
              </Place>
            );
          })}
        </ul>
      )}
      <Link href={treasuryRoutes.create} className={item} aria-current={pathname === treasuryRoutes.create ? "page" : undefined}>
        <Icon icon="plus" className="shrink-0" />
        {treasuryCopy.start.create}
      </Link>
    </>
  );
}

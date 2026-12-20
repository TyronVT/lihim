"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useRef } from "react";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/cn";
import type { Glyph } from "./glyphs";
import { Icon, type IconName } from "./icons";
import { Link } from "./link";
import { MENU_ITEM, MENU_PANEL, useMenuOpen } from "./use-menu-open";

interface ItemBase {
  label: string;
  icon?: IconName | Glyph;
  /** --danger label. Destructive items must open a ConfirmSheet, never act directly. */
  destructive?: boolean;
}

/** An item goes to a page (`href`) or does something (`onSelect`). */
export type OverflowMenuItem = ItemBase & ({ onSelect: () => void; href?: undefined } | { href: string; onSelect?: undefined });

export interface OverflowMenuProps {
  /** Accessible name of the 48 px trigger, e.g. "Options for Ana Reyes". */
  label?: string;
  items: OverflowMenuItem[];
  align?: "start" | "end";
  /** "more" for actions on one thing, "menu" for the pages of an area. */
  icon?: "more" | "menu";
  className?: string;
}

/**
 * "…" button (48 px) → small menu of 48 px items (Radix DropdownMenu). L4 uses it per
 * roster row for Remove. Non-modal so an item can hand focus straight to a ConfirmSheet
 * without the two focus traps fighting on close.
 */
export function OverflowMenu({ label = copy.common.moreOptions, items, align = "end", icon = "more", className }: OverflowMenuProps) {
  const menu = useMenuOpen();
  const outside = useRef(false);
  return (
    <DropdownMenu.Root {...menu.root}>
      <DropdownMenu.Trigger
        aria-label={label}
        className={cn(
          "inline-flex size-12 shrink-0 items-center justify-center rounded-md text-text-2 pressable",
          "hover:bg-surface-raised hover:text-text-1 data-[state=open]:bg-surface-raised data-[state=open]:text-text-1",
          className,
        )}
        {...menu.trigger}
      >
        <Icon icon={icon} size={icon === "menu" ? 24 : undefined} />
      </DropdownMenu.Trigger>
      {menu.mounted && (
        <DropdownMenu.Portal {...menu.portal}>
          <DropdownMenu.Content
            align={align}
            sideOffset={4}
            collisionPadding={12}
            className={cn(MENU_PANEL, "min-w-48")}
            // Radix gives the focus back with a scroll, which moves the page when the button is in a sticky bar.
            onCloseAutoFocus={(e) => {
              if (!outside.current) {
                e.preventDefault();
                menu.button?.focus({ preventScroll: true });
              }
              outside.current = false;
            }}
            {...menu.content}
            onInteractOutside={(e) => {
              menu.content.onInteractOutside(e);
              outside.current = !e.defaultPrevented;
            }}
          >
            {items.map((item) => {
              const cls = cn(MENU_ITEM, item.destructive ? "text-danger" : "text-text-1");
              const body = (
                <>
                  {item.icon && <Icon icon={item.icon} />}
                  <span className="min-w-0 wrap-anywhere">{item.label}</span>
                </>
              );
              return item.href !== undefined ? (
                <DropdownMenu.Item key={item.label} asChild>
                  <Link href={item.href} className={cls}>
                    {body}
                  </Link>
                </DropdownMenu.Item>
              ) : (
                <DropdownMenu.Item key={item.label} onSelect={item.onSelect} className={cls}>
                  {body}
                </DropdownMenu.Item>
              );
            })}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      )}
    </DropdownMenu.Root>
  );
}

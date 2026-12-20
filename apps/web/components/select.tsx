"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useEffect, useId, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Field, controlBase, describedBy } from "./form";
import type { Glyph } from "./glyphs";
import { Icon, type IconName } from "./icons";
import { MENU_ITEM, MENU_PANEL, useMenuOpen } from "./use-menu-open";

export interface SelectOption<V extends string> {
  value: V;
  label: string;
  /** Second line in the list. */
  description?: string;
  icon?: IconName | Glyph;
}

export interface SelectProps<V extends string> {
  value: V;
  onValueChange: (value: V) => void;
  options: SelectOption<V>[];
  label: string;
  /** Keep the label for screen readers only, e.g. a unit next to a number field. */
  hideLabel?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  disabled?: boolean;
  id?: string;
  className?: string;
}

/**
 * Choose one from a list, in our own look: 48 px rows and a check at the current one. Radix
 * DropdownMenu gives the place, the arrow keys and the type-ahead; the roles say what it is.
 * Two to four short options: use SegmentedControl, where all of them show.
 */
export function Select<V extends string>({ value, onValueChange, options, label, hideLabel, hint, error, disabled, id: idProp, className }: SelectProps<V>) {
  const auto = useId();
  const id = idProp ?? auto;
  const menu = useMenuOpen();
  const current = options.find((o) => o.value === value);
  const { open } = menu.root;
  useEffect(() => {
    if (!open) return;
    // After Radix has put the focus on the list itself.
    const frame = requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-list="${id}"] [aria-selected="true"]`)?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open, id]);
  const control = (
    <DropdownMenu.Root {...menu.root}>
      <DropdownMenu.Trigger
        id={id}
        disabled={disabled}
        role="combobox"
        aria-haspopup="listbox"
        aria-label={label}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        className={cn(controlBase, "flex min-h-12 items-center gap-2 py-2 text-left lg:min-h-11", hideLabel && className)}
        {...menu.trigger}
      >
        {current?.icon && <Icon icon={current.icon} />}
        <span className="min-w-0 flex-1 truncate">{current?.label}</span>
        <Icon icon="chevronsUpDown" className="text-text-3" />
      </DropdownMenu.Trigger>
      {menu.mounted && (
        <DropdownMenu.Portal {...menu.portal}>
          <DropdownMenu.Content
            data-list={id}
            role="listbox"
            aria-label={label}
            aria-labelledby={undefined}
            align="start"
            sideOffset={4}
            collisionPadding={12}
            className={cn(MENU_PANEL, "min-w-(--radix-dropdown-menu-trigger-width)")}
            {...menu.content}
          >
            {options.map((o) => (
              <DropdownMenu.Item
                key={o.value}
                role="option"
                aria-selected={o.value === value}
                textValue={o.label}
                onSelect={() => onValueChange(o.value)}
                className={cn(MENU_ITEM, "text-text-1")}
              >
                {o.icon && <Icon icon={o.icon} />}
                <span className="flex min-w-0 flex-1 flex-col">
                  {o.label}
                  {o.description && <span className="text-caption font-normal text-text-2">{o.description}</span>}
                </span>
                <Icon icon="check" className={cn(o.value !== value && "invisible")} />
              </DropdownMenu.Item>
            ))}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      )}
    </DropdownMenu.Root>
  );
  if (hideLabel && !hint && !error) return control;
  return (
    <Field id={id} label={hideLabel ? <span className="sr-only">{label}</span> : label} hint={hint} error={error} className={className}>
      {control}
    </Field>
  );
}

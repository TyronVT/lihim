"use client";

import * as RadioGroup from "@radix-ui/react-radio-group";
import { cn } from "@/lib/cn";
import type { Glyph } from "./glyphs";
import { Icon, type IconName } from "./icons";

export interface ChoiceCardsProps<V extends string> {
  /** null: nothing chosen yet. */
  value: V | null;
  onValueChange: (value: V) => void;
  options: { value: V; label: string; description?: string; icon: IconName | Glyph }[];
  /** Accessible name for the group. Use `labelledBy` to point at a visible question instead. */
  label?: string;
  labelledBy?: string;
  disabled?: boolean;
  className?: string;
}

/**
 * A choice that matters (approve or reject, the type of a thing): big cards with an icon. With
 * descriptions they are below each other on a phone, else side by side. A choice does nothing by
 * itself: a button commits it.
 */
export function ChoiceCards<V extends string>({ value, onValueChange, options, label, labelledBy, disabled, className }: ChoiceCardsProps<V>) {
  const described = options.some((o) => o.description);
  return (
    <RadioGroup.Root
      value={value}
      onValueChange={(v) => onValueChange(v as V)}
      aria-label={label}
      aria-labelledby={labelledBy}
      disabled={disabled}
      className={cn("grid gap-3", described ? "md:auto-cols-fr md:grid-flow-col" : "auto-cols-fr grid-flow-col", className)}
    >
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <RadioGroup.Item
            key={o.value}
            value={o.value}
            className={cn(
              "relative flex min-h-18 items-center gap-3 rounded-md border p-4 text-left pressable disabled:cursor-not-allowed disabled:opacity-60",
              !described && "flex-col items-start",
              "after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:border after:border-accent after:opacity-0 after:transition-opacity after:duration-fast",
              selected ? "border-accent bg-surface-raised after:opacity-100" : "border-border-control bg-surface enabled:hover:bg-surface-raised",
            )}
          >
            <Icon icon={o.icon} size={24} className={selected ? "text-text-1" : "text-text-2"} />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-body font-medium wrap-break-word text-text-1">{o.label}</span>
              {o.description && <span className="text-caption text-text-2">{o.description}</span>}
            </span>
            <Icon
              icon="check"
              className={cn("transition-opacity duration-fast", !described && "absolute top-4 right-4", !selected && "opacity-0")}
            />
          </RadioGroup.Item>
        );
      })}
    </RadioGroup.Root>
  );
}

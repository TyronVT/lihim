"use client";

import type { ReactNode } from "react";
import { Field } from "@/components";
import { cn } from "@/lib/cn";

export interface AmountFieldProps {
  id: string;
  label: string;
  /** "XLM". Also part of the accessible name. */
  unit: string;
  value: string;
  onChange: (value: string) => void;
  hint?: ReactNode;
  error?: string;
  disabled?: boolean;
}

/** The amount that a form is about: the one big number of its screen, typed in place. */
export function AmountField({ id, label, unit, value, onChange, hint, error, disabled }: AmountFieldProps) {
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <label
        htmlFor={id}
        className={cn(
          "flex min-h-20 cursor-text items-baseline gap-2 rounded-sm border border-border-control bg-surface px-4 py-3 transition-[border-color] duration-fast hover:border-text-3",
          "has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-accent has-[input[aria-invalid]]:border-danger",
        )}
      >
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className={cn(
            "h-13 w-full min-w-0 flex-1 bg-transparent tabular text-text-1 placeholder:text-text-3 focus-visible:outline-none",
            value.length > 16 ? "text-heading" : value.length > 9 ? "text-title" : "text-number",
          )}
        />
        <span className="shrink-0 text-heading font-medium text-text-2">{unit}</span>
      </label>
    </Field>
  );
}

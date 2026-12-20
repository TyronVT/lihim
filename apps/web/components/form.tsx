"use client";

import * as RadioGroup from "@radix-ui/react-radio-group";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import { useId, useState, type InputHTMLAttributes, type ReactNode, type Ref, type TextareaHTMLAttributes } from "react";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/cn";
import type { Glyph } from "./glyphs";
import { Icon, type IconName } from "./icons";

// Inputs are 16 px everywhere, also on desktop: anything smaller makes iOS zoom on focus.
export const controlBase =
  "w-full rounded-sm border border-border-control bg-surface px-3 text-[1rem] leading-[1.5rem] text-text-1 placeholder:text-text-3 " +
  "transition-[border-color,box-shadow] duration-fast hover:border-text-3 aria-invalid:border-danger " +
  "disabled:cursor-not-allowed disabled:border-border disabled:bg-surface-tint disabled:text-text-3";

interface FieldShellProps {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  /** Right-aligned text by the label, e.g. "24/80". */
  counter?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** Label + control + hint/error, wired with aria-describedby. Used by every field below. */
export function Field({ id, label, hint, error, counter, children, className }: FieldShellProps) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-label text-text-2">
          {label}
        </label>
        {counter && <span className="text-caption text-text-3 tabular">{counter}</span>}
      </div>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-caption text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-caption text-text-3">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export const describedBy = (id: string, hint?: ReactNode, error?: ReactNode) =>
  error ? `${id}-error` : hint ? `${id}-hint` : undefined;

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  counter?: ReactNode;
  /**
   * Decoration inside the input's right edge, e.g. L4's "/" key hint. Not interactive; hidden from
   * AT. Pad the input to match where it shows (`className="lg:[&_input]:pr-12"`).
   */
  end?: ReactNode;
  ref?: Ref<HTMLInputElement>;
}

/** Single-line input, 48 px tall (44 from lg), radius 6, 16 px text. */
export function TextField({ label, hint, error, counter, end, id: idProp, className, ...rest }: TextFieldProps) {
  const auto = useId();
  const id = idProp ?? auto;
  const input = (
    <input
      id={id}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(id, hint, error)}
      className={cn(controlBase, "h-12 lg:h-11")}
      {...rest}
    />
  );
  return (
    <Field id={id} label={label} hint={hint} error={error} counter={counter} className={className}>
      {end != null ? (
        <div className="relative">
          {input}
          <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center">
            {end}
          </span>
        </div>
      ) : (
        input
      )}
    </Field>
  );
}

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  counter?: ReactNode;
  ref?: Ref<HTMLTextAreaElement>;
}

/** Multi-line input, min 96 px, 16 px text. */
export function TextArea({ label, hint, error, counter, id: idProp, className, rows = 3, ...rest }: TextAreaProps) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <Field id={id} label={label} hint={hint} error={error} counter={counter} className={className}>
      <textarea
        id={id}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        className={cn(controlBase, "min-h-24 resize-y py-3")}
        {...rest}
      />
    </Field>
  );
}

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  id?: string;
  className?: string;
}

/**
 * Labelled switch row, e.g. L5 "Hide results until closing", L10 "Poll alerts". The WHOLE row
 * (min 56 px) is the hit target (R9): it's a <label> for the switch, so a tap anywhere toggles.
 */
export function Switch({ checked, onCheckedChange, label, description, disabled, id: idProp, className }: SwitchProps) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <label
      htmlFor={id}
      className={cn(
        "group/switch flex min-h-14 items-center justify-between gap-4",
        disabled ? "cursor-not-allowed" : "cursor-pointer",
        className,
      )}
    >
      <span className="flex min-w-0 flex-col">
        <span id={`${id}-label`} className={cn("text-body", disabled ? "text-text-3" : "text-text-1")}>
          {label}
        </span>
        {description && (
          <span id={`${id}-desc`} className="text-caption text-text-3">
            {description}
          </span>
        )}
      </span>
      <SwitchPrimitive.Root
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        aria-labelledby={`${id}-label`}
        aria-describedby={description ? `${id}-desc` : undefined}
        className={cn(
          "relative h-7 w-12 shrink-0 rounded-full border transition-[background-color,border-color,opacity] duration-appear",
          !disabled && "group-active/switch:opacity-75 group-active/switch:duration-press",
          "border-border-control bg-surface data-[state=checked]:border-accent data-[state=checked]:bg-accent",
          "disabled:cursor-not-allowed disabled:opacity-60",
        )}
      >
        {/* Placed by its two edges, so it stretches a little on the way. */}
        <SwitchPrimitive.Thumb
          data-dir={checked ? "right" : "left"}
          className={cn("two-edge absolute inset-y-[3px] rounded-full", checked ? "right-[3px] left-[23px] bg-bg" : "right-[23px] left-[3px] bg-text-2")}
        />
      </SwitchPrimitive.Root>
    </label>
  );
}

export interface SegmentedControlProps<V extends string> {
  value: V;
  onValueChange: (value: V) => void;
  /** Two to four options with short labels. For more, or for long ones, use ChoiceCards or Select. */
  options: { value: V; label: string; icon?: IconName | Glyph }[];
  /** Accessible name for the group. */
  label: string;
  disabled?: boolean;
  className?: string;
}

/**
 * Choose-one control (Radix RadioGroup; arrows select — fine here, nothing is committed).
 * E.g. L5 poll type: Single choice / Yes–No / Rating 1–5. The mark slides to the new option. In a
 * narrow place the icon goes above the word.
 */
export function SegmentedControl<V extends string>({ value, onValueChange, options, label, disabled, className }: SegmentedControlProps<V>) {
  const index = options.findIndex((o) => o.value === value);
  const [last, setLast] = useState({ index, dir: "right" });
  if (last.index !== index) setLast({ index, dir: index > last.index ? "right" : "left" });
  const share = 100 / options.length;
  return (
    <RadioGroup.Root
      value={value}
      onValueChange={(v) => onValueChange(v as V)}
      aria-label={label}
      disabled={disabled}
      orientation="horizontal"
      className={cn("@container w-full rounded-md border border-border bg-surface p-0.5", disabled && "opacity-60", className)}
    >
      <div className="relative grid auto-cols-fr grid-flow-col">
        {index >= 0 && (
          <span
            aria-hidden
            data-dir={last.dir}
            className="two-edge absolute inset-y-0 rounded-sm border-2 border-accent bg-accent/10"
            style={{ left: `${index * share}%`, right: `${(options.length - 1 - index) * share}%` }}
          />
        )}
        {options.map((o) => (
          <RadioGroup.Item
            key={o.value}
            value={o.value}
            className="relative flex min-h-12 min-w-0 items-center justify-center gap-x-1.5 gap-y-0.5 rounded-sm px-1 py-1 text-label text-text-2 pressable hover:text-text-1 disabled:cursor-not-allowed data-[state=checked]:text-text-1 @max-[21rem]:flex-col lg:min-h-11"
          >
            {o.icon && <Icon icon={o.icon} />}
            <span className="max-w-full min-w-0 text-center wrap-break-word">{o.label}</span>
          </RadioGroup.Item>
        ))}
      </div>
    </RadioGroup.Root>
  );
}

export interface StepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label: ReactNode;
  /** Shown under the control — L1 uses it for "why min size exists". */
  hint?: ReactNode;
  error?: ReactNode;
  /** Unit after the number, e.g. "members". */
  unit?: string;
  disabled?: boolean;
  /** Goes on the input. */
  id?: string;
  className?: string;
}

/**
 * Number between − and + buttons. A tap on the number lets the member type it: each number in the
 * range counts at once, and a number outside it goes to the nearest end when the field loses the
 * focus. Arrow keys, Home and End work too.
 */
export function Stepper({ value, onChange, min = 0, max = 999, step = 1, label, hint, error, unit, disabled, id: idProp, className }: StepperProps) {
  const auto = useId();
  const id = idProp ?? auto;
  // Only while the member types, so "" and "1" of "12" do not jump to the minimum.
  const [draft, setDraft] = useState<string | null>(null);
  const set = (n: number) => {
    setDraft(null);
    const v = Math.min(max, Math.max(min, n));
    if (v !== value) onChange(v);
  };
  const commit = () => {
    if (draft !== null) set(draft === "" ? value : Number(draft));
  };
  const text = draft ?? String(value);
  const btn =
    "inline-flex size-12 shrink-0 items-center justify-center rounded-sm border border-border-control text-text-1 pressable hover:bg-surface-tint disabled:cursor-not-allowed disabled:border-border disabled:bg-surface-tint disabled:text-text-3 lg:size-11";
  return (
    <Field id={id} label={label} hint={hint} error={error} className={className}>
      <div className="flex items-center gap-3">
        <button type="button" className={btn} aria-label={copy.common.decrease} onClick={() => set(value - step)} disabled={disabled || value <= min}>
          <Icon icon="minus" />
        </button>
        <label
          htmlFor={id}
          className="flex min-h-12 min-w-0 flex-1 cursor-text flex-wrap items-baseline justify-center gap-x-2 rounded-sm bg-surface px-2 py-2.5 lg:min-h-11 lg:py-2"
        >
          <input
            id={id}
            role="spinbutton"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            value={text}
            disabled={disabled}
            aria-valuenow={value}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuetext={unit ? `${value} ${unit}` : undefined}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy(id, hint, error)}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => {
              const next = e.target.value.replace(/\D/g, "").slice(0, String(max).length);
              setDraft(next);
              const n = Number(next);
              if (next !== "" && n >= min && n <= max && n !== value) onChange(n);
            }}
            onBlur={commit}
            onKeyDown={(e) => {
              const map: Record<string, number> = { ArrowUp: value + step, ArrowDown: value - step, Home: min, End: max };
              const next = map[e.key];
              if (next !== undefined) {
                e.preventDefault();
                set(next);
              } else if (e.key === "Enter") commit();
            }}
            // The dotted line says that the number can be typed.
            className="border-b border-dotted border-text-3 bg-transparent text-center text-[1.25rem] leading-[1.75rem] font-semibold text-text-1 tabular disabled:border-transparent disabled:text-text-3"
            style={{ width: `${Math.max(text.length, 2) + 0.5}ch` }}
          />
          {unit && <span className="text-label text-text-2">{unit}</span>}
        </label>
        <button type="button" className={btn} aria-label={copy.common.increase} onClick={() => set(value + step)} disabled={disabled || value >= max}>
          <Icon icon="plus" />
        </button>
      </div>
    </Field>
  );
}

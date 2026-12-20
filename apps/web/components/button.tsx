"use client";

import { Slot, Slottable } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes, MouseEvent, ReactNode, Ref } from "react";
import { cn } from "@/lib/cn";
import type { Glyph } from "./glyphs";
import { Icon, type IconName } from "./icons";
import { useBusy } from "./use-busy";

export const buttonVariants = cva(
  // Off uses fixed tokens, not opacity: a label at 40 % is hard to read in the light theme.
  [
    "inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-center text-button pressable aria-busy:cursor-progress",
    "disabled:cursor-not-allowed disabled:border disabled:border-border disabled:bg-surface-tint disabled:text-text-3",
    "not-aria-busy:aria-disabled:cursor-not-allowed not-aria-busy:aria-disabled:border not-aria-busy:aria-disabled:border-border not-aria-busy:aria-disabled:bg-surface-tint not-aria-busy:aria-disabled:text-text-3",
  ],
  {
    variants: {
      variant: {
        /** One per screen. Inverse fill (light on dark). */
        primary: "bg-primary-bg text-primary-fg enabled:hover:opacity-90",
        secondary: "border border-border-control bg-transparent text-text-1 enabled:hover:bg-surface-tint",
        /** Always behind a ConfirmSheet. */
        destructive: "border border-border-control bg-transparent text-danger enabled:hover:bg-surface-tint",
        /** Text-only tertiary action (e.g. "Who can see what"). Still 48 px tall. */
        ghost: "bg-transparent text-text-2 hover:text-text-1",
      },
      /** Phone height. From lg every button is 44. */
      size: {
        default: "min-h-12 lg:min-h-11",
        large: "min-h-14 lg:min-h-11",
      },
      block: {
        true: "w-full",
        false: "w-auto",
      },
    },
    defaultVariants: { variant: "primary", block: true },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  /** Render the child element (e.g. next/link <Link>) with button styling. */
  asChild?: boolean;
  /**
   * Busy: a press does nothing, and after 300 ms a spinner takes the place of the icon and
   * `loadingLabel` the place of the words. The width does not change and the focus stays here.
   */
  loading?: boolean;
  /** "Sending…". Without it, the words stay. */
  loadingLabel?: ReactNode;
  /**
   * Leading icon before the words (design/ICONS.md → Placement rules). Every button has one:
   * the spinner needs its place.
   */
  icon?: IconName | Glyph;
  ref?: Ref<HTMLButtonElement>;
}

/**
 * Button: full width by default (`block={false}` for inline), radius 8. On a phone the primary is
 * 56 tall and the others 48; give the secondary beside a primary `size="large"`. 44 from lg.
 *
 * `disabled` takes the button out of the Tab order. To say why it is off, pass `aria-disabled` and
 * an `onClick` that shows the reason.
 */
export function Button({
  className,
  variant,
  size = variant == null || variant === "primary" ? "large" : "default",
  block,
  asChild,
  loading = false,
  loadingLabel,
  icon,
  children,
  type = "button",
  onClick,
  ...props
}: ButtonProps) {
  const busy = useBusy(loading);
  const cls = cn(buttonVariants({ variant, size, block }), className);

  if (asChild)
    return (
      <Slot data-button="" className={cls} onClick={onClick} {...props}>
        {icon && <Icon icon={icon} />}
        {/* Slottable: the icon goes inside the child (e.g. <Link>), before its words. */}
        <Slottable>{children}</Slottable>
      </Slot>
    );

  // Not `disabled` while it works: the browser takes the focus away from a disabled button.
  const blocked = loading || busy;
  return (
    <button
      type={type}
      className={cls}
      aria-busy={blocked || undefined}
      aria-disabled={blocked || undefined}
      onClick={(e: MouseEvent<HTMLButtonElement>) => {
        if (blocked) e.preventDefault(); // also stops a submit
        else onClick?.(e);
      }}
      {...props}
    >
      {loadingLabel && children ? (
        <Swap
          on={busy}
          from={
            <>
              {icon && <Icon icon={icon} />}
              {children}
            </>
          }
          to={
            <>
              <Icon icon="spinner" className={cn(busy && "animate-spinner")} />
              {loadingLabel}
            </>
          }
        />
      ) : (
        <>
          {busy ? <Icon icon="spinner" className="animate-spinner" /> : icon && <Icon icon={icon} />}
          {children}
        </>
      )}
    </button>
  );
}

/** Two labels (each can have its icon) in one place. The wider one sets the width, so nothing around it moves. */
export function Swap({ on, from, to }: { on: boolean; from: ReactNode; to: ReactNode }) {
  return (
    <span className="grid min-w-0 *:col-start-1 *:row-start-1">
      <span className={cn("flex items-center justify-center gap-2", on && "invisible")}>{from}</span>
      <span className={cn("flex items-center justify-center gap-2", !on && "invisible")}>{to}</span>
    </span>
  );
}

import { cn } from "@/lib/cn";
import { groupDigits } from "@/lib/format";

export interface AmountProps {
  /** "1250.5" or "1,250.5": the thousands get a comma here. */
  value: string;
  /** "XLM", "members". */
  unit: string;
  /** number: the one big figure of a screen. heading: in a card. body: in a list or a summary. */
  size?: "number" | "heading" | "body";
  className?: string;
}

/** A number with its unit smaller and greyer. A long number gets a smaller size, so it stays on one line at 360 px. */
export function Amount({ value, unit, size = "body", className }: AmountProps) {
  const text = groupDigits(value);
  const big = text.length > 16 ? "text-heading" : text.length > 9 ? "text-title" : "text-number";
  return (
    <span className={cn("inline-flex max-w-full flex-wrap items-baseline gap-x-1.5 text-text-1", className)}>
      <span
        className={cn(
          "min-w-0 wrap-anywhere tabular",
          size === "number" && big,
          size === "heading" && "text-heading",
          size === "body" && "font-medium",
        )}
      >
        {text}
      </span>{" "}
      <span className={cn("text-text-2", size === "number" ? "text-heading font-medium" : size === "heading" ? "text-label" : "text-[0.875em]")}>
        {unit}
      </span>
    </span>
  );
}

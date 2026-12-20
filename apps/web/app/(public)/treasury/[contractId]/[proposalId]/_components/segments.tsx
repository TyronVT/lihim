import { cn } from "@/lib/cn";

/** A bar with one part for each vote that counts. The words next to it say the same, so it is hidden from screen readers. */
export function Segments({ filled, total }: { filled: number; total: number }) {
  return (
    <div aria-hidden className="flex gap-1">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={cn("h-2 min-w-0 flex-1 rounded-xs transition-colors duration-appear", i < filled ? "bg-bar-fill" : "bg-bar-track")} />
      ))}
    </div>
  );
}

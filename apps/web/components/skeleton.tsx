import { copy } from "@/lib/copy";
import { cn } from "@/lib/cn";

/**
 * Placeholder block with a slow shimmer. It takes its place at once and shows after 300 ms, so a
 * quick read does not flash. Give it the height of the real thing. To keep it for at least 450 ms
 * (slow reads), see `useBusy`.
 */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("skeleton rounded-xs", className)} />;
}

/** `count` row-height placeholders with a screen-reader "Loading…". */
export function SkeletonList({ count = 3, className }: { count?: number; className?: string }) {
  return (
    <div role="status" className={cn("flex flex-col gap-card-gap", className)}>
      <span className="sr-only">{copy.common.loading}</span>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className="h-17 rounded-lg" />
      ))}
    </div>
  );
}

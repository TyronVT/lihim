import type { ReactNode } from "react";
import { PinnedFooter } from "@/components";

/**
 * What finishes the task of a screen, with its status or error above the button: after the last
 * field from lg, pinned at the bottom below that. Only one of the two is displayed.
 */
export function PageActions({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="hidden flex-col items-end gap-3 lg:[[data-shell]_&]:flex [&>a,&>button]:w-auto">{children}</div>
      <PinnedFooter>{children}</PinnedFooter>
    </>
  );
}

/** One line of status or error above the button. `alert`: read out at once. */
export function ActionNote({ icon, alert, children }: { icon?: ReactNode; alert?: boolean; children: ReactNode }) {
  return (
    <p role={alert ? "alert" : undefined} className="flex items-start gap-2 text-label text-text-1">
      {icon}
      <span className="min-w-0 wrap-anywhere">{children}</span>
    </p>
  );
}

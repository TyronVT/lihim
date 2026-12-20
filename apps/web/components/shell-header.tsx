import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { BackButton } from "./back-button";

export interface ShellHeaderProps {
  /** The page's h1 at ≥ lg (the AppBar's h1 is hidden there). */
  title: ReactNode;
  /** One line of context: "31 members · You're the admin". Any inline or block content. */
  context?: ReactNode;
  /** Pushed pages: link back to the parent, named after it ("Art Guild"). */
  back?: { href: string; label?: string; onBack?: () => void };
  /**
   * THE primary action the PinnedFooter holds on compact (still one primary per screen), plus
   * at most a secondary before it. Buttons render at their natural width here.
   */
  actions?: ReactNode;
  /** id on the h1, e.g. for aria-labelledby. */
  titleId?: string;
  className?: string;
}

/**
 * Desktop page header: Back and the title on one row, context under the title, actions on the
 * right. Pass it to `<Screen header={…}>`, which shows it as a band at ≥ lg inside a shell only. Not the in-content `PageHeader` (hero + heading).
 */
export function ShellHeader({
  title,
  context,
  back,
  actions,
  titleId,
  className,
}: ShellHeaderProps) {
  return (
    <div className={cn("flex items-start justify-between gap-6", className)}>
      <div className="flex min-w-0 items-start gap-1">
        {/* The 44 px target is taller than the line of the title; the margin takes that back. */}
        {back && <BackButton {...back} className="-my-[7px]" />}
        <div className="flex min-w-0 flex-col gap-1">
          <h1 id={titleId} className="text-title wrap-anywhere text-text-1">
            {title}
          </h1>
          {context && <div className="text-body text-text-2">{context}</div>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 *:w-auto">{actions}</div>}
    </div>
  );
}

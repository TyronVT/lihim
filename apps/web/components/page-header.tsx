import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { BackButton } from "./back-button";
import { Illustration, type IllustrationName } from "./illustration";

export interface PageHeaderProps {
  /** Optional hero illustration (one per screen, ≥ 48 px). */
  illustration?: IllustrationName;
  illustrationSize?: number;
  /** Alt for the illustration; decorative by default. */
  illustrationAlt?: string;
  title: ReactNode;
  /** Back on the row of the title, for screens without an AppBar (the treasury). */
  back?: { href: string; label: string };
  description?: ReactNode;
  /** h1 when the AppBar has no title (e.g. home); h2 otherwise. */
  level?: 1 | 2;
  /** `display` size (L6 question / L7 headline) instead of `title`. */
  display?: boolean;
  className?: string;
  id?: string;
}

/** In-content screen heading with optional hero illustration. */
export function PageHeader({
  illustration,
  illustrationSize = 64,
  illustrationAlt,
  title,
  back,
  description,
  level = 2,
  display,
  className,
  id,
}: PageHeaderProps) {
  const H = level === 1 ? "h1" : "h2";
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {illustration && <Illustration name={illustration} size={illustrationSize} alt={illustrationAlt} />}
      <div className="flex items-start gap-1">
        {back && <BackButton {...back} className="-my-[5px]" />}
        <H id={id} className={cn(display ? "text-display" : "text-title", "min-w-0 wrap-anywhere text-text-1")}>
          {title}
        </H>
      </div>
      {description && <div className="text-body text-text-2">{description}</div>}
    </div>
  );
}

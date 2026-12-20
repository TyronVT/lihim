import { copy } from "@/lib/copy";
import { cn } from "@/lib/cn";
import { INFO } from "@/lib/routes";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { Icon } from "./icons";
import { Link } from "./link";
import { HIDE_IN_SHELL_LG } from "./shell-classes";

export interface FooterLinksProps {
  className?: string;
}

const row =
  "flex min-h-12 items-center gap-3 px-1 text-label text-text-2 pressable-row hover:text-text-1";

/**
 * The last rows of Home: Treasury, Settings and Information, 48 px each. Hidden at ≥ lg inside a
 * shell, where the sidebar has these links.
 */
export function FooterLinks({ className }: FooterLinksProps) {
  return (
    <nav aria-label={copy.shell.footerLabel} className={cn("flex flex-col divide-y divide-border", HIDE_IN_SHELL_LG, className)}>
      <Link href={treasuryRoutes.start} className={row}>
        <Icon icon="treasury" className="shrink-0" />
        <span className="flex-1">{copy.shell.treasury}</span>
        <span className="text-caption text-text-3">{copy.shell.treasuryNote}</span>
        <Icon icon="chevronRight" className="shrink-0 text-text-3" />
      </Link>
      <Link href="/settings" className={row}>
        <Icon icon="settings" className="shrink-0" />
        <span className="flex-1">{copy.shell.settings}</span>
        <Icon icon="chevronRight" className="shrink-0 text-text-3" />
      </Link>
      <Link href={INFO} className={row}>
        <Icon icon="info" className="shrink-0" />
        <span className="flex-1">{copy.shell.info}</span>
        <Icon icon="chevronRight" className="shrink-0 text-text-3" />
      </Link>
    </nav>
  );
}

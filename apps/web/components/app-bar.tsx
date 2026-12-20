import type { ReactNode } from "react";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/cn";
import { BackButton } from "./back-button";
import type { Glyph } from "./glyphs";
import { APP_BAR_ICON_SIZE, Icon, type IconName } from "./icons";
import { Link } from "./link";
import { HIDE_IN_SHELL_LG } from "./shell-classes";

export interface AppBarProps {
  /** Screen title, `heading` size, two lines at most. */
  title?: ReactNode;
  /** Back target. Omit only on Home; the L3 hub goes back to APP_HOME (never "/", the landing page). */
  backHref?: string;
  /** Accessible label for the back link. Default "Back". */
  backLabel?: string;
  /** Back does this in place of the link: the page before, or the step before on the same page. */
  onBack?: () => void;
  /** Right slot: icon buttons / overflow menu (keep ≥ 48 px targets). */
  right?: ReactNode;
  /**
   * Add a Settings (gear) link after `right`. Signed-in screens only: on compact/medium there is
   * no tab bar, so this is how Settings and Sign out stay one tap away from anywhere.
   */
  settings?: boolean;
  /** Widen the inner container to 720 to align with `<Screen wide>`. */
  wide?: boolean;
  /**
   * Keep showing at ≥ lg inside a shell. Default false: there the sidebar / focused top bar and
   * the Screen's ShellHeader replace the app bar (lihim-UIUX-SPEC.md §3).
   */
  keepOnDesktop?: boolean;
  className?: string;
}

/**
 * Top app bar: sticky, 56 px, back arrow + title + optional right slot.
 * There's no global tab bar; this is the only navigation chrome on compact/medium. Inside a
 * shell it hides itself at ≥ lg — give the Screen a `header={<ShellHeader …/>}` for that size.
 */
export function AppBar({
  title,
  backHref,
  backLabel = copy.common.back,
  onBack,
  right,
  settings,
  wide,
  keepOnDesktop,
  className,
}: AppBarProps) {
  const trailing = (right || settings) && (
    <div className="-mr-3 flex shrink-0 items-center gap-1">
      {right}
      {settings && <AppBarAction label={copy.shell.settings} icon="settings" href="/settings" />}
    </div>
  );
  return (
    <header className={cn("sticky top-0 z-30 bg-bg pt-[env(safe-area-inset-top)]", !keepOnDesktop && HIDE_IN_SHELL_LG, className)}>
      <div
        className={cn(
          "mx-auto flex min-h-14 w-full items-center gap-1 px-gutter-safe",
          wide ? "max-w-wide" : "max-w-app md:max-w-form",
        )}
      >
        {backHref && (
          <BackButton href={backHref} label={backLabel} onBack={onBack} />
        )}
        <h1 className="line-clamp-2 min-w-0 flex-1 py-1 text-heading wrap-anywhere text-text-1">{title}</h1>
        {trailing}
      </div>
    </header>
  );
}

export interface AppBarActionProps {
  /** Required: icon-only buttons need a name. */
  label: string;
  icon: IconName | Glyph;
  onClick?: () => void;
  href?: string;
}

/** 48 px icon button for AppBar's `right` slot (button, or link when `href`). */
export function AppBarAction({ label, icon, onClick, href }: AppBarActionProps) {
  const cls =
    "inline-flex size-12 items-center justify-center rounded-md text-text-1 pressable hover:bg-surface-raised";
  if (href)
    return (
      <Link href={href} aria-label={label} className={cls}>
        <Icon icon={icon} size={APP_BAR_ICON_SIZE} />
      </Link>
    );
  return (
    <button type="button" aria-label={label} onClick={onClick} className={cls}>
      <Icon icon={icon} size={APP_BAR_ICON_SIZE} />
    </button>
  );
}

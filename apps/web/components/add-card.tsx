import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { Glyph } from "./glyphs";
import { Icon, type IconName } from "./icons";
import { Link } from "./link";

export interface AddCardProps {
  /** "New group", "Add a member". */
  children: ReactNode;
  icon?: IconName | Glyph;
  href?: string;
  onClick?: () => void;
  className?: string;
}

/** Dashed card at the end of a list, where the next thing goes. For the one main action use Button. */
export function AddCard({ children, icon = "plus", href, onClick, className }: AddCardProps) {
  const cls = cn(
    "flex min-h-14 w-full items-center justify-center gap-2 rounded-md border border-dashed border-border-control px-4 py-3 text-center text-button text-text-2 pressable hover:bg-surface-tint hover:text-text-1",
    className,
  );
  const body = (
    <>
      <Icon icon={icon} />
      {children}
    </>
  );
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  );
}

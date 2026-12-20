"use client";

import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { INFO } from "@/lib/routes";
import { Icon } from "./icons";
import { Link } from "./link";

/** The "i" of a bar: the one way to the pages that only explain (/info). */
export function InfoLink({ className }: { className?: string }) {
  const pathname = usePathname();
  return (
    <Link
      href={INFO}
      aria-label={copy.shell.info}
      title={copy.shell.info}
      aria-current={pathname === INFO ? "page" : pathname.startsWith(`${INFO}/`) ? "true" : undefined}
      className={cn(
        "inline-flex size-11 shrink-0 items-center justify-center rounded-md text-text-2 pressable hover:bg-surface-raised hover:text-text-1 [&[aria-current]]:text-text-1",
        className,
      )}
    >
      <Icon icon="info" />
    </Link>
  );
}

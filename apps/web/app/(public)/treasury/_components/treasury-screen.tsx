import type { ReactNode } from "react";
import Link from "next/link";
import { HIDE_IN_SHELL_LG, Icon, PageHeader, Screen, ShellHeader, type ScreenWidth } from "@/components";
import { cn } from "@/lib/cn";

export interface TreasuryScreenProps {
  title: string;
  description?: ReactNode;
  back?: { href: string; label: string };
  width?: ScreenWidth;
  children: ReactNode;
}

/** The frame of every treasury screen: one h1, the back link and the content column. */
export function TreasuryScreen({ title, description, back, width, children }: TreasuryScreenProps) {
  return (
    <Screen width={width} header={<ShellHeader title={title} context={description} back={back} />}>
      <div className={cn("flex flex-col gap-2", HIDE_IN_SHELL_LG)}>
        {back && (
          <Link href={back.href} className="-ml-2 inline-flex min-h-12 items-center gap-1.5 self-start rounded-md px-2 text-label text-text-2 hover:text-text-1">
            <Icon icon="arrowLeft" size={16} />
            {back.label}
          </Link>
        )}
        <PageHeader level={1} title={title} description={description} />
      </div>
      {children}
    </Screen>
  );
}

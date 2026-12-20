import type { ReactNode } from "react";
import { HIDE_IN_SHELL_LG, PageHeader, Screen, ShellHeader, type ScreenWidth } from "@/components";
import { cn } from "@/lib/cn";

export interface TreasuryScreenProps {
  title: string;
  description?: ReactNode;
  back?: { href: string; label: string; onBack?: () => void };
  /** One icon button on the row of the title, such as RefreshButton. */
  action?: ReactNode;
  width?: ScreenWidth;
  /** Right column from lg with `width="full"`. On a phone it comes after the content. */
  rail?: ReactNode;
  /** The screen has a PinnedFooter (see FormActions). */
  withFooter?: boolean;
  children: ReactNode;
}

/** The frame of every treasury screen: one h1, the back link and the content column. */
export function TreasuryScreen({ title, description, back, action, width, rail, withFooter, children }: TreasuryScreenProps) {
  return (
    <Screen
      width={width}
      rail={rail}
      withFooter={withFooter}
      header={<ShellHeader title={title} context={description} back={back} actions={action && <div className="-my-[7px] -mr-3">{action}</div>} />}
    >
      <div className={cn("flex items-start justify-between gap-2", HIDE_IN_SHELL_LG)}>
        <PageHeader level={1} title={title} back={back} description={description} className="min-w-0 flex-1" />
        {action && <div className="-my-[5px] -mr-3">{action}</div>}
      </div>
      {children}
    </Screen>
  );
}

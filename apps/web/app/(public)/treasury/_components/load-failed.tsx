import type { ReactNode } from "react";
import { Button, Notice, type IconName } from "@/components";
import { Link } from "@/components/link";
import { copy } from "@/lib/copy";
import { TreasuryScreen, type TreasuryScreenProps } from "./treasury-screen";

export interface LoadFailedProps extends Pick<TreasuryScreenProps, "title"> {
  back: NonNullable<TreasuryScreenProps["back"]>;
  /** What went wrong. */
  heading: string;
  children?: ReactNode;
  /** The way on, when a new try is not the first thing to do. */
  leave?: { href: string; label: string; icon: IconName };
  retry?: () => void;
}

/** A treasury or a proposal that cannot be shown: what went wrong and what to do, the same on every page. */
export function LoadFailed({ title, back, heading, children, leave, retry }: LoadFailedProps) {
  return (
    <TreasuryScreen title={title} back={back} width="form">
      <Notice
        tone="danger"
        title={heading}
        action={
          <div className="flex flex-col gap-3">
            {leave && (
              <Button asChild icon={leave.icon}>
                <Link href={leave.href}>{leave.label}</Link>
              </Button>
            )}
            {retry && (
              <Button variant={leave ? "secondary" : "primary"} size="large" icon="retry" onClick={retry}>
                {copy.common.retry}
              </Button>
            )}
          </div>
        }
      >
        {children}
      </Notice>
    </TreasuryScreen>
  );
}

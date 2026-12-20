import { Fragment, type ReactNode } from "react";
import { Icon, type IconName } from "@/components";
import { cn } from "@/lib/cn";

/** Short facts in one line, "Proposal 2 · Voting is open". One that does not fit goes to the next line as a whole. */
export function Meta({ parts }: { parts: ReactNode[] }) {
  return (
    <span className="wrap-anywhere tabular">
      {parts.filter(Boolean).map((part, i) => (
        <Fragment key={i}>
          {i > 0 && " · "}
          <span className="inline-block">{part}</span>
        </Fragment>
      ))}
    </span>
  );
}

/** The fact that stands out in a Meta line. */
export function MetaMark({ icon, iconClassName, children }: { icon: IconName; iconClassName?: string; children: ReactNode }) {
  return (
    <span className="font-medium text-text-1">
      <Icon icon={icon} size={16} className={cn("mr-1 inline align-text-bottom", iconClassName)} />
      {children}
    </span>
  );
}

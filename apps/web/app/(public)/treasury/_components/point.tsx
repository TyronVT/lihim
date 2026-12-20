import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components";
import { cn } from "@/lib/cn";

type Tone = "info" | "success" | "warning" | "danger" | "busy";

const LOOK: Record<Tone, { icon: IconName; className: string }> = {
  info: { icon: "info", className: "text-text-2" },
  success: { icon: "success", className: "text-success" },
  warning: { icon: "warning", className: "text-warning" },
  danger: { icon: "alert", className: "text-danger" },
  busy: { icon: "spinner", className: "animate-spinner text-text-2" },
};

export interface PointProps {
  tone?: Tone;
  title: ReactNode;
  children?: ReactNode;
  /** A link or a button below the words. */
  action?: ReactNode;
  /** Only for something that appears after an action. A text that is always there has no role. */
  role?: "status" | "alert";
}

/** One thing to know, inside a card: a small mark, a title and its explanation. Notice is the same as a card of its own. */
export function Point({ tone = "info", title, children, action, role }: PointProps) {
  const { icon, className } = LOOK[tone];
  return (
    <div role={role} className={cn("flex items-start gap-3", role && "animate-fade-in")}>
      <Icon icon={icon} className={cn("mt-0.5 shrink-0", className)} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-body font-semibold wrap-anywhere text-text-1">{title}</p>
        {children && <div className="text-label font-normal wrap-anywhere text-text-2">{children}</div>}
        {action}
      </div>
    </div>
  );
}

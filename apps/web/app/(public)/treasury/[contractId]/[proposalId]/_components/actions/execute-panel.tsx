import { Button } from "@/components";
import { treasuryCopy } from "@/lib/treasury/copy";
import type { ActionPanelProps } from "./types";

// shortcut: the button does nothing yet, LIH-38 replaces this file.
export function ExecutePanel({ proposal }: ActionPanelProps) {
  const { execute, executeChange } = treasuryCopy.proposal.actionLabels;
  return <Button disabled>{proposal.kind.tag === "Payment" ? execute : executeChange}</Button>;
}

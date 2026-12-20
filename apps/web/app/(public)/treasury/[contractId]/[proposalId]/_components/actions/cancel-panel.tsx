import { Button } from "@/components";
import { treasuryCopy } from "@/lib/treasury/copy";
import type { ActionPanelProps } from "./types";

// shortcut: the button does nothing yet, LIH-37 replaces this file.
export function CancelPanel({}: ActionPanelProps) {
  return <Button disabled>{treasuryCopy.proposal.actionLabels.cancel}</Button>;
}

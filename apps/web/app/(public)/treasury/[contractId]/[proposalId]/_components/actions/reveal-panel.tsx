import { Button } from "@/components";
import { treasuryCopy } from "@/lib/treasury/copy";
import type { ActionPanelProps } from "./types";

// shortcut: the button does nothing yet, LIH-36 replaces this file.
export function RevealPanel({}: ActionPanelProps) {
  return <Button disabled>{treasuryCopy.proposal.actionLabels.reveal}</Button>;
}

import { Button } from "@/components";
import { treasuryCopy } from "@/lib/treasury/copy";
import type { ActionPanelProps } from "./types";

// shortcut: the button does nothing yet, LIH-35 replaces this file.
export function VotePanel({}: ActionPanelProps) {
  return <Button disabled>{treasuryCopy.proposal.actionLabels.vote}</Button>;
}

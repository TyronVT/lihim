import { useState } from "react";
import { useTreasury } from "@/lib/treasury/treasury-context";

/** For what holds the skeletons that replace other skeletons: they show at once, not after 300 ms, so that the page does not blink. */
export const SKELETON_NOW = "[&_.skeleton]:animate-none [&_.skeleton]:after:[animation-delay:0s]";

/** `SKELETON_NOW` if the skeleton of the treasury itself was on screen until now. */
export function useSkeletonClass(): string | undefined {
  const { openedAt } = useTreasury();
  const [follows] = useState(() => performance.now() - openedAt < 300);
  return follows ? SKELETON_NOW : undefined;
}

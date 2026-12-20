import { truncateMiddle } from "@/lib/format";
import { useSavedTreasuries } from "@/lib/treasury/saved";

/** The name that the user gave this treasury, or its short address, so that two treasuries do not look the same. */
export function useHomeTitle(contractId: string): string {
  const name = useSavedTreasuries().find(({ id }) => id === contractId)?.name;
  return name || truncateMiddle(contractId, 4, 4).replace("…", "\u2060…\u2060"); // word joiners keep it on one line
}

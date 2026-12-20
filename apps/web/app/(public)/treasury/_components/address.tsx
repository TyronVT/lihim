import { HashChip } from "@/components";
import { treasuryCopy } from "@/lib/treasury/copy";

/** A Stellar address, short. Tap it for the full value, or copy the full value with the button. */
export function Address({ value, you }: { value: string; you?: boolean }) {
  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-2">
      <HashChip value={value} label={treasuryCopy.wallet.address} head={4} tail={4} />
      {you && (
        <span className="inline-flex h-6 items-center rounded-full border border-border px-2.5 text-caption font-medium text-text-1">
          {treasuryCopy.wallet.you}
        </span>
      )}
    </span>
  );
}

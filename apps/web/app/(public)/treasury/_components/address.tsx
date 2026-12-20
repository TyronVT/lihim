import { CopyButton, HashChip, Icon, Sheet } from "@/components";
import { copy } from "@/lib/copy";
import { chunkHex, truncateMiddle } from "@/lib/format";
import { treasuryCopy } from "@/lib/treasury/copy";

const label = treasuryCopy.wallet.address;

/** A Stellar address, short. Tap it for the full value, or copy the full value with the button. */
export function Address({ value, you }: { value: string; you?: boolean }) {
  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-2">
      <HashChip value={value} label={label} head={4} tail={4} />
      {you && <span className="text-caption font-medium text-text-2">{treasuryCopy.wallet.you}</span>}
    </span>
  );
}

/** The same as a row of a list: one control, so twenty members are twenty Tab stops and not forty. */
export function AddressRow({ value, you }: { value: string; you?: boolean }) {
  const short = truncateMiddle(value, 4, 4);
  return (
    <Sheet
      title={label}
      footer={<CopyButton value={value} />}
      trigger={
        <button
          type="button"
          aria-label={`${label}: ${short}${you ? ` ${treasuryCopy.wallet.you}` : ""}. ${copy.common.showFull}`}
          className="flex min-h-12 w-full items-center gap-2 px-card text-left pressable-row -outline-offset-2 hover:bg-surface-raised lg:min-h-11"
        >
          <span className="font-mono text-mono text-text-1">{short}</span>
          {you && <span className="text-caption font-medium text-text-2">{treasuryCopy.wallet.you}</span>}
          <Icon icon="chevronRight" size={16} className="ml-auto shrink-0 text-text-3" />
        </button>
      }
    >
      <p className="sr-only">{value}</p>
      <div aria-hidden className="flex flex-wrap gap-x-3 gap-y-1 rounded-sm bg-surface-raised p-3 font-mono text-mono text-text-1">
        {chunkHex(value).map((chunk, i) => (
          <span key={i}>{chunk}</span>
        ))}
      </div>
    </Sheet>
  );
}

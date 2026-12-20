"use client";

import { useEffect, useState } from "react";
import { ledgerTime } from "./client";

/**
 * Ledger time in seconds, ticking each second, or null until the first read. It is the local
 * clock corrected by the ledger's, so a wrong device clock does not move the steps. It is an
 * estimate: read the proposal again when a step ends.
 */
export function useLedgerNow(): bigint | null {
  const [now, setNow] = useState<bigint | null>(null);
  useEffect(() => {
    let offset: bigint | null = null;
    let stopped = false;
    const local = () => BigInt(Math.floor(Date.now() / 1000));
    const tick = () => offset !== null && setNow(local() + offset);
    const sync = () =>
      ledgerTime().then(
        (time) => {
          if (stopped) return;
          offset = time - local();
          tick();
        },
        () => {}, // keep the last offset; the screen's own read reports a network failure
      );
    void sync();
    const ticking = setInterval(tick, 1_000);
    const syncing = setInterval(() => void sync(), 60_000);
    return () => {
      stopped = true;
      clearInterval(ticking);
      clearInterval(syncing);
    };
  }, []);
  return now;
}

const UNITS = [
  ["day", 86_400n],
  ["hour", 3_600n],
  ["minute", 60n],
  ["second", 1n],
] as const;

/** "2 days 3 hours": exact by default, or cut to the largest `units`. */
export function formatDuration(seconds: bigint, units = 4): string {
  const parts: string[] = [];
  let left = seconds;
  for (const [unit, size] of UNITS) {
    const count = left / size;
    if (count > 0n) parts.push(`${count} ${unit}${count === 1n ? "" : "s"}`);
    left %= size;
  }
  return parts.slice(0, units).join(" ") || "0 seconds";
}

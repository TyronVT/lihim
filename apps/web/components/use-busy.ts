"use client";

import { useEffect, useRef, useState } from "react";
import { LOADER_HOLD_MS, LOADER_WAIT_MS } from "@/lib/data/hooks";

/**
 * True while a loader must be on screen: from 300 ms after `busy` starts, for at least 450 ms.
 * Work that already runs on the first render shows at once, because there is nothing else to show.
 */
export function useBusy(busy: boolean): boolean {
  const [shown, setShown] = useState(busy);
  const since = useRef(0);
  useEffect(() => {
    if (busy === shown) return;
    const wait = busy ? LOADER_WAIT_MS : Math.max(0, LOADER_HOLD_MS - (performance.now() - since.current));
    const timer = setTimeout(() => {
      since.current = performance.now();
      setShown(busy);
    }, wait);
    return () => clearTimeout(timer);
  }, [busy, shown]);
  return shown;
}

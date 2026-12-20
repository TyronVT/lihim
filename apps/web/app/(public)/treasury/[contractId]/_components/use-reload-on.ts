import { useEffect, useRef } from "react";

/** Reads a query again when `value` changes. Unlike a new `deps` value, the old data stays on screen meanwhile. */
export function useReloadOn(value: unknown, reload: () => void) {
  const last = useRef(value);
  useEffect(() => {
    if (last.current === value) return;
    last.current = value;
    reload();
  }, [value, reload]);
}

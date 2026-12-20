import { useRef, useState } from "react";
import { flushSync } from "react-dom";

/**
 * A long list in parts. After "Show more" the focus goes to the first new row, because the button
 * can be gone. Put `list` on the element that has the rows as its children.
 */
export function useShown<T extends HTMLElement>(first: number) {
  const [shown, setShown] = useState(first);
  const list = useRef<T>(null);
  const show = (next: number) => {
    flushSync(() => setShown(next));
    list.current?.children[shown]?.querySelector<HTMLElement>("a, button")?.focus({ preventScroll: true });
  };
  return { shown, list, show };
}

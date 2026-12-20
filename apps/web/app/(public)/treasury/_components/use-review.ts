"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";

/**
 * The two steps of a form: what is typed, then the review. Back, also the one of the browser or the
 * phone, goes from the review to the form. Put `content` on an element with tabIndex -1: it takes the
 * focus when the step changes. `locked`: it is being sent, so Back stays on the review.
 */
export function useReview<T>(locked: boolean, onBack: () => void) {
  const [review, setReview] = useState<T | null>(null);
  const open = review !== null;

  const content = useRef<HTMLDivElement>(null);
  const shown = useRef(open);
  useEffect(() => {
    if (shown.current === open) return;
    shown.current = open;
    content.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [open]);

  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const left = useEffectEvent(() => {
    if (locked) return window.history.pushState(null, "");
    onBack();
    setReview(null);
  });
  useEffect(() => {
    if (!open) return;
    const listener = () => left();
    window.addEventListener("popstate", listener);
    return () => window.removeEventListener("popstate", listener);
  }, [open]);

  return {
    review,
    content,
    show: (value: T) => {
      if (!mounted.current) return; // the person left while the form was checked
      if (!open) window.history.pushState(null, "");
      setReview(value);
    },
    back: () => window.history.back(),
  };
}

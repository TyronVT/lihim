"use client";

import { useEffect, useRef } from "react";
import { flushSync } from "react-dom";

const MD = "(min-width: 768px)";

/** Resistance past an edge: the sheet follows less and less, and never goes further than 1/4 of its height. */
export function rubberBand(y: number, height: number): number {
  const limit = height / 4;
  const d = Math.abs(y);
  return Math.sign(y) * ((d * limit * 0.55) / (limit + d * 0.55));
}

/** A flick down closes from anywhere. A slow drag closes after 40 %, unless the finger moves back up. */
export function shouldClose(y: number, height: number, velocity: number): boolean {
  return (velocity > 0.5 && y > 10) || (y > height * 0.4 && velocity > -0.1);
}

/** How long a flicked sheet takes to leave, so that it goes on at the speed of the finger. */
export function flickMs(distance: number, velocity: number): number {
  return Math.min(320, Math.max(80, distance / velocity));
}

interface Options {
  panel: HTMLElement | null;
  scrim: HTMLElement | null;
  /** The part that scrolls. A drag starts only when it is at its top. */
  scroller: HTMLElement | null;
  /** While work runs, the sheet gives a little and comes back. */
  locked: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Drag the bottom sheet down to close it (phones only). A finger can start anywhere, a mouse only
 * on the grabber (`[data-grabber]`). A finger stops a sheet that moves, also one that leaves, and
 * takes it from there.
 */
export function useSheetDrag({ panel, scrim, scroller, locked, onOpenChange }: Options) {
  const latest = useRef({ locked, onOpenChange });
  useEffect(() => {
    latest.current = { locked, onOpenChange };
  });

  useEffect(() => {
    if (!panel || !scrim) return;
    let state: "idle" | "maybe" | "dragging" = "idle";
    let startX = 0;
    let startY = 0;
    let base = 0;
    let y = 0;
    let fromGrabber = false;
    let samples: { t: number; y: number }[] = [];

    const moving = () => [...panel.getAnimations(), ...scrim.getAnimations()];
    const letGo = () => {
      state = "idle";
      for (const a of moving()) a.play();
    };

    const begin = (px: number, py: number, target: EventTarget | null) => {
      const el = target instanceof Element ? target : null;
      if (matchMedia(MD).matches || el?.closest("input, textarea, select")) return;
      state = "maybe";
      startX = px;
      startY = py;
      fromGrabber = !!el?.closest("[data-grabber]");
      for (const a of moving()) a.pause();
    };
    const move = (px: number, py: number, t: number, event: Event) => {
      if (state === "idle") return;
      const dx = px - startX;
      const dy = py - startY;
      if (state === "maybe") {
        const sideways = Math.abs(dx) > Math.abs(dy);
        const leaving = panel.dataset.state === "closed";
        if (!fromGrabber && !leaving && (dy < 0 || sideways || (scroller?.scrollTop ?? 0) > 0)) {
          if (Math.abs(dy) > 2 || Math.abs(dx) > 2) letGo(); // a scroll, not a drag
          return;
        }
        // Before the threshold too, or the browser starts its own scroll and keeps the finger.
        if (event.cancelable) event.preventDefault();
        if (Math.abs(dy) < 6) return;
        // A finger on a sheet that leaves opens it again. The release decides.
        if (leaving) flushSync(() => latest.current.onOpenChange(true));
        if (panel.dataset.state === "closed") return letGo();
        state = "dragging";
        startY = py;
        const keyboard = parseFloat(getComputedStyle(panel).bottom) || 0;
        base = panel.getAnimations().length ? panel.getBoundingClientRect().bottom - (window.innerHeight - keyboard) : 0;
        samples = [];
        panel.style.transition = "none";
        scrim.style.transition = "none";
      }
      if (event.cancelable) event.preventDefault();
      const raw = base + py - startY;
      const height = panel.offsetHeight;
      y = raw < 0 || latest.current.locked ? rubberBand(raw, height) : raw;
      samples = [...samples.filter((s) => t - s.t < 100), { t, y }];
      panel.style.translate = `0 ${y}px`;
      scrim.style.opacity = String(1 - Math.max(0, y) / height);
    };
    const release = (cancelled: boolean) => {
      if (state !== "dragging") return letGo();
      state = "idle";
      const first = samples[0];
      const last = samples.at(-1);
      const velocity = first && last && last.t > first.t ? (last.y - first.y) / (last.t - first.t) : 0;
      const height = panel.offsetHeight;
      const close = !cancelled && !latest.current.locked && shouldClose(y, height, velocity);
      // The state must change before the inline position goes, or the sheet turns towards open first.
      if (close) flushSync(() => latest.current.onOpenChange(false));
      const closed = panel.dataset.state === "closed";
      for (const el of [panel, scrim]) {
        el.style.transition = "";
        if (!closed || velocity <= 0.5) continue; // a slow release leaves like any other close
        el.style.transitionDuration = `${flickMs(height - y, velocity)}ms`;
        el.style.transitionTimingFunction = "linear";
      }
      scrim.style.opacity = "";
      // With reduced motion the sheet fades where the finger left it.
      if (!closed || !matchMedia("(prefers-reduced-motion: reduce)").matches) panel.style.translate = "";
    };

    const touchStart = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (e.touches.length > 1 || !touch) return release(true);
      begin(touch.clientX, touch.clientY, e.target);
    };
    const touchMove = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (touch) move(touch.clientX, touch.clientY, e.timeStamp, e);
    };
    const touchEnd = () => release(false);
    const touchCancel = () => release(true);

    const mouseMove = (e: MouseEvent) => move(e.clientX, e.clientY, e.timeStamp, e);
    const mouseUp = () => {
      release(false);
      window.removeEventListener("mousemove", mouseMove);
      window.removeEventListener("mouseup", mouseUp);
    };
    const mouseDown = (e: MouseEvent) => {
      if (e.button !== 0 || !(e.target instanceof Element) || !e.target.closest("[data-grabber]")) return;
      begin(e.clientX, e.clientY, e.target);
      window.addEventListener("mousemove", mouseMove);
      window.addEventListener("mouseup", mouseUp);
    };

    panel.addEventListener("touchstart", touchStart, { passive: true });
    panel.addEventListener("touchmove", touchMove, { passive: false });
    panel.addEventListener("touchend", touchEnd);
    panel.addEventListener("touchcancel", touchCancel);
    panel.addEventListener("mousedown", mouseDown);
    return () => {
      panel.removeEventListener("touchstart", touchStart);
      panel.removeEventListener("touchmove", touchMove);
      panel.removeEventListener("touchend", touchEnd);
      panel.removeEventListener("touchcancel", touchCancel);
      panel.removeEventListener("mousedown", mouseDown);
      window.removeEventListener("mousemove", mouseMove);
      window.removeEventListener("mouseup", mouseUp);
    };
  }, [panel, scrim, scroller]);
}

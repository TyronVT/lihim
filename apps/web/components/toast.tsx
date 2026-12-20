"use client";

import { useRef, type CSSProperties } from "react";
import { Toaster as Sonner, toast as sonnerToast, type ExternalToast, type ToastT } from "sonner";
import { copy } from "@/lib/copy";
import { MEDIA, useMediaQuery } from "@/lib/media";
import { Icon } from "./icons";

/**
 * App-wide toaster. Mount once (app/layout.tsx). One visible at a time, 4 s; a tap closes it.
 * Phones: full width, above the pinned footer, or at the top while a sheet is open. From lg:
 * bottom right, 400 wide. A toast that has the keyboard focus stays.
 */
export function Toaster() {
  const desktop = useMediaQuery(MEDIA.lg);
  const held = useRef<ToastT>(undefined);
  return (
    <div
      onFocus={(e) => {
        if (e.currentTarget.contains(e.relatedTarget)) return;
        held.current = visible();
        if (held.current) change(held.current, { duration: Infinity });
      }}
      onBlur={(e) => {
        if (e.currentTarget.contains(e.relatedTarget)) return;
        const toast = held.current;
        if (toast && visible()?.id === toast.id) change(toast, { duration: toast.duration });
      }}
      onClick={(e) => {
        if (e.target instanceof Element && e.target.closest("[data-sonner-toast]") && !e.target.closest("button"))
          sonnerToast.dismiss();
      }}
    >
      <Sonner
        position={desktop ? "bottom-right" : "bottom-center"}
        style={{ "--width": "400px" } as CSSProperties}
        visibleToasts={1}
        duration={4000}
        gap={8}
        offset={{ top: "calc(24px + env(safe-area-inset-top))", bottom: "calc(var(--footer-height, 0px) + 24px)", right: "24px" }}
        mobileOffset={{
          top: "calc(12px + env(safe-area-inset-top))",
          bottom: "calc(max(var(--footer-height, 0px), env(safe-area-inset-bottom)) + 12px)",
          left: "16px",
          right: "16px",
        }}
        icons={{
          success: <Icon icon="success" className="text-success" />,
          error: <Icon icon="alert" className="text-danger" />,
          close: <Icon icon="close" />,
        }}
        toastOptions={{
          unstyled: true,
          closeButtonAriaLabel: copy.common.close,
          classNames: {
            // pointer-events: an open dialog takes them from everything outside it.
            toast:
              "pointer-events-auto flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-md border border-border bg-surface-raised px-4 py-1.5 text-label text-text-1 shadow-raised",
            title: "text-label text-text-1",
            description: "text-caption text-text-2",
            content: "min-w-0 flex-1 py-1.5 wrap-anywhere",
            icon: "shrink-0",
            actionButton:
              "-mr-2 inline-flex min-h-11 shrink-0 items-center gap-2 rounded-sm px-3 text-label font-semibold text-text-1 pressable hover:bg-surface-tint",
            closeButton:
              "order-last -mr-3 inline-flex size-11 shrink-0 items-center justify-center rounded-sm text-text-2 pressable hover:text-text-1",
          },
        }}
      />
    </div>
  );
}

const visible = () => sonnerToast.getToasts().find((t): t is ToastT => !("dismiss" in t));

/** Change a toast that is on screen. Its time starts again. */
const change = (toast: ToastT, next: ExternalToast) => sonnerToast(toast.title, { id: toast.id, ...next });

/** The sheet is gone, so a toast at the top goes to its usual place and does not cover the header. */
export function toastToBottom() {
  const toast = visible();
  if (toast?.position) change(toast, { position: undefined });
}

/** One at a time. On a phone an open sheet has the bottom of the screen, so the toast goes to the top. */
function show(kind: "message" | "success" | "error", message: string, options?: ExternalToast) {
  const overSheet =
    !window.matchMedia("(min-width: 768px)").matches && !!document.querySelector('[data-sheet][data-state="open"]');
  sonnerToast.dismiss();
  return sonnerToast[kind](message, { ...(overSheet && { position: "top-center" as const }), ...options });
}

/**
 * Show a toast. Replaces any visible one (max one at a time).
 * @example notify(copy.common.copied) · notify.success(copy.join.joinedShort)
 */
export const notify = Object.assign((message: string) => show("message", message), {
  success: (message: string) => show("success", message),
  /** Stays until the member closes it, because there can be something to do. */
  error: (message: string) => show("error", message, { duration: Infinity, closeButton: true }),
  /** After something that can be taken back: "Treasury removed" + Undo, for 8 s. Do the work first. */
  undo: (message: string, onUndo: () => void) =>
    show("message", message, {
      duration: 8000,
      action: {
        label: (
          <>
            <Icon icon="undo" />
            {copy.common.undo}
          </>
        ),
        onClick: onUndo,
      },
    }),
});

"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/cn";
import { Button } from "./button";
import type { Glyph } from "./glyphs";
import { Icon, type IconName } from "./icons";
import { useSheetDrag } from "./sheet-drag";
import { SummaryList, type SummaryItem } from "./summary-list";
import { toastToBottom } from "./toast";
import { useMounted } from "./use-mounted";

export interface SheetProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Element that opens the sheet (rendered via Radix Trigger asChild). */
  trigger?: ReactNode;
  /** Required for screen readers; hide visually with `hideTitle`. */
  title: ReactNode;
  hideTitle?: boolean;
  description?: ReactNode;
  children?: ReactNode;
  /** Pinned actions at the bottom of the sheet. */
  footer?: ReactNode;
  /** What went wrong, shown right above the actions and read out. */
  error?: ReactNode;
  /** Work runs: nothing closes the sheet until it ends. */
  locked?: boolean;
  className?: string;
  /** Focus something here if the thing that opened the sheet is gone when it closes. */
  onCloseAutoFocus?: () => void;
}

/** Android Back closes the sheet, not the page. Not in the TypeScript DOM types yet. */
interface CloseWatcherLike extends EventTarget {
  destroy(): void;
}
type CloseWatcherClass = new () => CloseWatcherLike;

const FIELD = "input:not([type=hidden], [type=file], [type=radio], [type=checkbox], [readonly], :disabled), textarea:not([readonly], :disabled)";

/** What had the focus before the sheet. An item of a menu is gone by then, so its menu button counts. */
function findOpener(): HTMLElement | null {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || active === document.body) return null;
  const menu = active.closest("[role=menu], [role=listbox]");
  return menu ? document.getElementById(menu.getAttribute("aria-labelledby") ?? "") : active;
}

/**
 * Responsive sheet (Radix Dialog):
 * - below 768: bottom sheet with a grabber. Drag down, tap outside, Esc or Back closes it.
 * - from 768: a centred dialog, 480 px wide.
 * A close turns around an opening, and the other way, from where the sheet is. The focus goes to
 * the first field, else the title, and back to the opener.
 */
export function Sheet({
  open: openProp,
  onOpenChange,
  trigger,
  title,
  hideTitle,
  description,
  children,
  footer,
  error,
  locked = false,
  className,
  onCloseAutoFocus,
}: SheetProps) {
  const [inner, setInner] = useState(false);
  const open = openProp ?? inner;
  const [panel, setPanel] = useState<HTMLDivElement | null>(null);
  const [scrim, setScrim] = useState<HTMLDivElement | null>(null);
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const mounted = useMounted(open, panel);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  const setOpen = (next: boolean) => {
    if (next === open || (!next && locked)) return;
    setInner(next);
    onOpenChange?.(next);
  };
  useSheetDrag({ panel, scrim, scroller, locked, onOpenChange: setOpen });

  const focusFirst = (content: HTMLElement) => {
    const field = content.querySelector<HTMLInputElement>(FIELD);
    const target = field ?? content.querySelector<HTMLElement>("[data-autofocus]") ?? titleRef.current;
    target?.focus({ preventScroll: true });
    if (target === field) field?.select();
  };

  useEffect(() => {
    if (!panel) return;
    if (!open) return toastToBottom();
    // Left over from a drag that closed the sheet.
    for (const el of [panel, scrim]) {
      for (const name of ["transition-duration", "transition-timing-function", "translate"]) el?.style.removeProperty(name);
    }
  }, [open, panel, scrim]);

  const latest = useRef({ setOpen, locked, focusFirst });
  useEffect(() => {
    latest.current = { setOpen, locked, focusFirst };
  });

  // Opened again before it was gone: Radix sets the focus only for a new panel.
  useEffect(() => {
    if (!panel || open) return;
    return () => {
      if (panel.isConnected && !panel.contains(document.activeElement)) latest.current.focusFirst(panel);
    };
  }, [open, panel]);

  useEffect(() => {
    const Watcher = (window as unknown as { CloseWatcher?: CloseWatcherClass }).CloseWatcher;
    if (!open || !Watcher || matchMedia("(min-width: 768px)").matches) return;
    const watcher = new Watcher();
    watcher.addEventListener("cancel", (e) => latest.current.locked && e.preventDefault());
    watcher.addEventListener("close", () => latest.current.setOpen(false));
    return () => watcher.destroy();
  }, [open]);

  // A centred dialog grows at both ends. With an error it grows only up, so the buttons stay in place.
  useLayoutEffect(() => {
    const height = alertRef.current?.offsetHeight;
    panel?.style.setProperty("--error", height ? `${height + 12}px` : "0px");
  }, [error, panel]);

  // iOS puts the keyboard over the page, so the sheet moves up by its height.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!open || !panel || !viewport) return;
    const measure = () => {
      if (viewport.scale > 1) return; // pinch zoom, not a keyboard
      const keyboard = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      panel.style.setProperty("--keyboard", `${Math.round(keyboard)}px`);
    };
    measure();
    viewport.addEventListener("resize", measure);
    viewport.addEventListener("scroll", measure);
    return () => {
      viewport.removeEventListener("resize", measure);
      viewport.removeEventListener("scroll", measure);
    };
  }, [open, panel]);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      {trigger && (
        <Dialog.Trigger asChild ref={triggerRef}>
          {trigger}
        </Dialog.Trigger>
      )}
      {mounted && (
        <Dialog.Portal forceMount>
          <Dialog.Overlay forceMount ref={setScrim} className="sheet-scrim fixed inset-0 z-40 bg-overlay" />
          <Dialog.Content
            forceMount
            ref={setPanel}
            data-sheet=""
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              opener.current = findOpener();
              focusFirst(e.currentTarget as HTMLElement);
            }}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              onCloseAutoFocus?.();
              if (document.activeElement && document.activeElement !== document.body) return;
              const back = [triggerRef.current, opener.current].find((el) => el?.isConnected);
              if (back) return back.focus({ preventScroll: true });
              const h1 = Array.from(document.querySelectorAll("h1")).find((el) => el.checkVisibility());
              if (!h1) return;
              h1.tabIndex = -1;
              h1.focus({ preventScroll: true });
            }}
            // Only a press on the scrim closes. A press on a toast does not, nor one on the opener
            // while the sheet leaves, which opens it again.
            onInteractOutside={(e) => {
              if (e.target !== scrim) e.preventDefault();
            }}
            {...(!description && { "aria-describedby": undefined })}
            className={cn(
              "sheet-panel fixed inset-x-0 bottom-(--keyboard,0px) z-50 mx-auto flex w-full max-w-app flex-col rounded-t-lg border border-b-0 border-border bg-surface shadow-raised",
              "max-h-[min(85dvh,100dvh-24px-var(--keyboard,0px))]",
              // Centred with margins (not translate), so the transform of the motion is free.
              "md:inset-0 md:bottom-(--error,0px) md:m-auto md:h-fit md:rounded-lg md:border-b",
              className,
            )}
          >
            <div data-grabber="" className="flex h-6 shrink-0 cursor-grab touch-none items-center justify-center md:hidden">
              <span className={cn("h-[5px] w-10 rounded-xs bg-border-control", locked && "invisible")} />
            </div>
            <div
              ref={setScroller}
              className={cn(
                "flex min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain rounded-t-lg px-gutter-safe pb-4 md:pt-5",
                footer && "scroll-edge",
              )}
            >
              <div className={cn("flex flex-col gap-1 pr-10", hideTitle && !description && "sr-only")}>
                <Dialog.Title ref={titleRef} tabIndex={-1} className={cn("text-heading text-text-1", hideTitle && "sr-only")}>
                  {title}
                </Dialog.Title>
                {description && (
                  <Dialog.Description asChild>
                    <div className="text-body text-text-2">{description}</div>
                  </Dialog.Description>
                )}
              </div>
              {children && <div>{children}</div>}
            </div>
            {(footer || error) && (
              <div className="flex shrink-0 flex-col gap-3 px-gutter-safe pt-3">
                <div ref={alertRef} role="alert" className="empty:hidden">
                  {error && (
                    <p className="flex animate-fade-in items-start gap-2 text-label text-text-1">
                      <Icon icon="alert" className="text-danger" />
                      <span className="min-w-0 wrap-anywhere">{error}</span>
                    </p>
                  )}
                </div>
                {footer}
              </div>
            )}
            <div className="h-[calc(16px+env(safe-area-inset-bottom))] shrink-0 md:h-5" />
            {/* Last, so Tab reaches the content first. */}
            <Dialog.Close
              disabled={locked}
              aria-label={copy.common.close}
              className="absolute top-3 right-2 inline-flex size-12 items-center justify-center rounded-md bg-surface text-text-2 pressable hover:text-text-1 disabled:opacity-40 md:top-2"
            >
              <Icon icon="close" size={24} />
            </Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      )}
    </Dialog.Root>
  );
}

export interface ConfirmSheetProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactNode;
  title: ReactNode;
  body?: ReactNode;
  /** What the member confirms: amount, to whom, from which account. */
  summary?: SummaryItem[];
  /** More than a summary: a field, a warning. Below the summary. */
  children?: ReactNode;
  /** Why the last try failed. The sheet stays open. */
  error?: ReactNode;
  confirmLabel: string;
  /** Leading icon on the confirm button (e.g. "removeMember", "linkOff", "leave"). */
  confirmIcon?: IconName | Glyph;
  cancelLabel?: string;
  /** Leading icon of the second button when it does more than close, e.g. "edit". */
  cancelIcon?: IconName | Glyph;
  /** Destructive confirm (remove member). The focus starts on Cancel. */
  destructive?: boolean;
  /** May be async; the sheet shows the busy label and closes on success. Throw to keep it open. */
  onConfirm: () => void | Promise<void>;
  /** "Removing…". Without it the words stay and only the spinner shows. */
  busyLabel?: string;
  onCloseAutoFocus?: SheetProps["onCloseAutoFocus"];
}

/**
 * The question before something that cannot be taken back or that moves money. Bottom sheet on
 * phones, small dialog from 768. For something that can be taken back, use `notify.undo`.
 */
export function ConfirmSheet({
  open: openProp,
  onOpenChange,
  trigger,
  title,
  body,
  summary,
  children,
  error,
  confirmLabel,
  confirmIcon,
  cancelLabel = copy.common.cancel,
  cancelIcon = "close",
  destructive,
  onConfirm,
  busyLabel,
  onCloseAutoFocus,
}: ConfirmSheetProps) {
  const [inner, setInner] = useState(false);
  const [busy, setBusy] = useState(false);
  const open = openProp ?? inner;
  const setOpen = (v: boolean) => {
    setInner(v);
    onOpenChange?.(v);
  };
  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
      setOpen(false);
    } catch {
      // The caller shows the reason with `error`, or with a toast.
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      open={open}
      onOpenChange={setOpen}
      trigger={trigger}
      onCloseAutoFocus={onCloseAutoFocus}
      title={title}
      description={body}
      locked={busy}
      error={!busy && error}
      footer={
        <div className="flex flex-col gap-3 md:flex-row-reverse">
          <Button
            variant={destructive ? "destructive" : "primary"}
            size="large"
            icon={confirmIcon ?? "check"}
            onClick={confirm}
            loading={busy}
            loadingLabel={busyLabel}
            className="md:w-auto"
          >
            {confirmLabel}
          </Button>
          <Button
            variant="secondary"
            size="large"
            icon={cancelIcon}
            onClick={() => setOpen(false)}
            disabled={busy}
            data-autofocus={destructive ? "" : undefined}
            className="md:w-auto"
          >
            {cancelLabel}
          </Button>
        </div>
      }
    >
      {(summary || children) && (
        <div className="flex flex-col gap-4">
          {summary && <SummaryList items={summary} />}
          {children}
        </div>
      )}
    </Sheet>
  );
}

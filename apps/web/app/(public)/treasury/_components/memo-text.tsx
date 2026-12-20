"use client";

import { useCallback, useState } from "react";
import { Icon, TextArea } from "@/components";
import { cn } from "@/lib/cn";
import { treasuryCopy } from "@/lib/treasury/copy";

const copy = treasuryCopy.proposal.memo;

/** The contract keeps only a hash, so a memo has no limit. A longer one only gets a warning. */
const LONG = 280;
const CLAMP = "line-clamp-6";

export interface MemoFieldProps {
  id: string;
  label: string;
  hint: string;
  error?: string;
  value: string;
  onChange: (value: string) => void;
}

export function MemoField({ id, label, hint, error, value, onChange }: MemoFieldProps) {
  return (
    <TextArea
      id={id}
      label={label}
      hint={value.length > LONG ? `${hint} ${treasuryCopy.payment.memoLong}` : hint}
      counter={value.length > LONG * 0.8 ? `${value.length}/${LONG}` : undefined}
      error={error}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

/** A memo as it was typed. A long one starts short. */
export function MemoText({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  const measure = useCallback((el: HTMLParagraphElement | null) => {
    if (!el) return;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth && el.classList.contains(CLAMP)) setLong(el.scrollHeight > el.clientHeight + 8); // 8: more than a letter that is higher than its line
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="flex flex-col items-start">
      <p ref={measure} className={cn("w-full text-body wrap-anywhere whitespace-pre-wrap text-text-1", !open && CLAMP)}>
        {text}
      </p>
      {long && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="-mb-2 inline-flex min-h-12 items-center gap-1.5 text-label text-text-2 pressable hover:text-text-1"
        >
          <Icon icon="chevronDown" className={cn(open && "rotate-180")} />
          {open ? copy.showLess : copy.showAll}
        </button>
      )}
    </div>
  );
}

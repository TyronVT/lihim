"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Button, HashChip, Icon, Panel, TextArea } from "@/components";
import { cn } from "@/lib/cn";
import { treasuryCopy } from "@/lib/treasury/copy";
import { memoFragment } from "@/lib/treasury/memo";
import { MemoText } from "../../../_components/memo-text";
import { Point } from "../../../_components/point";
import { ShareLink } from "../../../_components/share-link";
import type { MemoCheckState } from "./use-memo-check";

const copy = treasuryCopy.proposal.memo;
const share = treasuryCopy.payment;

export const MEMO_ID = "memo";

/** What the proposal is for: the text, if the link or the field has it, or how to get it. */
export function MemoCheck({ memo: { expected, linked, text, setTyped, known } }: { memo: MemoCheckState }) {
  const [asked, setAsked] = useState(false);
  const path = usePathname();
  const fromLink = known !== null && known === linked;
  const field = asked || linked !== null;

  return (
    <Panel title={copy.title}>
      <div id={MEMO_ID} tabIndex={-1} className="flex scroll-mt-24 flex-col gap-4 outline-none">
        {fromLink ? (
          <div className="flex flex-col gap-2">
            <MemoText text={known} />
            <Verdict matches />
          </div>
        ) : (
          <>
            {linked === null && !known && <Point title={copy.missingTitle}>{copy.missing}</Point>}
            {field ? (
              <CheckField text={text} onChange={setTyped} matches={known !== null} focus={asked} />
            ) : (
              <Button variant="secondary" icon="verify" onClick={() => setAsked(true)}>
                {copy.check}
              </Button>
            )}
          </>
        )}
        {known && (
          <div className="flex flex-col gap-3 border-t border-border pt-4">
            <p className="text-label font-normal text-text-2">{share.shareBody}</p>
            <ShareLink path={path + memoFragment(known)} label={share.copyLink} />
          </div>
        )}
        <details className="group -mb-2 border-t border-border">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 text-label text-text-2 pressable-row hover:text-text-1 [&::-webkit-details-marker]:hidden">
            {copy.details}
            <Icon icon="chevronDown" className="group-open:rotate-180" />
          </summary>
          <div className="flex flex-col gap-1 pb-3">
            <p className="text-label text-text-2">{copy.hash}</p>
            <HashChip value={expected} label={copy.hash} />
            <p className="text-caption text-text-3">{copy.explain}</p>
          </div>
        </details>
      </div>
    </Panel>
  );
}

const PAUSE_MS = 600;

/** A text that matches says so at once. One that does not waits until the person stops typing. */
function CheckField({ text, onChange, matches, focus }: { text: string; onChange: (text: string) => void; matches: boolean; focus: boolean }) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [checked, setChecked] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setChecked(text), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text]);
  useEffect(() => {
    if (focus) field.current?.focus();
  }, [focus]);
  return (
    <div className="flex flex-col gap-2">
      <TextArea
        ref={field}
        label={copy.label}
        hint={copy.hint}
        value={text}
        onChange={(event) => onChange(event.target.value)}
        onBlur={() => setChecked(text)}
      />
      <div className="min-h-6">{text && (matches || checked === text) && <Verdict matches={matches} />}</div>
    </div>
  );
}

function Verdict({ matches }: { matches: boolean }) {
  return (
    <p role="status" className="flex animate-fade-in items-start gap-2 text-label text-text-1">
      <Icon icon={matches ? "success" : "alert"} className={cn("shrink-0", matches ? "text-success" : "text-danger")} />
      {matches ? copy.matches : copy.differs}
    </p>
  );
}

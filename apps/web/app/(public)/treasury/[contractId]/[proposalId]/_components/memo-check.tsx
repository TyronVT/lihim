"use client";

import { useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { Card, HashChip, Icon, Section, TextArea } from "@/components";
import { treasuryCopy } from "@/lib/treasury/copy";
import { memoFragment, memoFromFragment, memoHash } from "@/lib/treasury/memo";
import { cn } from "@/lib/cn";
import { ShareLink } from "../../../_components/share-link";

const copy = treasuryCopy.proposal.memo;
const share = treasuryCopy.payment;

function onHashChange(notify: () => void) {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
}

const toHex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

/** Checks a memo text, from the link or typed in, against the hash in the contract. */
export function MemoCheck({ hash }: { hash: Uint8Array }) {
  const fragment = useSyncExternalStore(onHashChange, () => window.location.hash, () => "");
  const linked = memoFromFragment(fragment);
  const [typed, setTyped] = useState<string | null>(null);
  const expected = toHex(hash);
  const matches = (text: string) => toHex(memoHash(text)) === expected;
  const text = typed ?? linked ?? "";
  const known = [linked, text].find((memo) => memo && matches(memo));
  const path = usePathname();

  return (
    <Section title={copy.title}>
      <Card className="flex flex-col gap-4">
        {linked && matches(linked) ? (
          <div className="flex flex-col gap-2">
            <p className="text-label text-text-2">{copy.fromLink}</p>
            <p className="text-body break-words whitespace-pre-wrap text-text-1">{linked}</p>
            <Verdict matches />
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <TextArea label={copy.label} hint={copy.hint} value={text} onChange={(event) => setTyped(event.target.value)} />
            {text && <Verdict matches={matches(text)} />}
          </div>
        )}
        <div className="flex flex-col gap-1">
          <p className="text-label text-text-2">{copy.hash}</p>
          <HashChip value={expected} label={copy.hash} />
          <p className="text-caption text-text-3">{copy.explain}</p>
        </div>
        {known && (
          <div className="flex flex-col gap-3 border-t border-border pt-4">
            <div className="flex flex-col gap-1">
              <p className="text-heading text-text-1">{share.shareTitle}</p>
              <p className="text-label text-text-2">{share.shareBody}</p>
            </div>
            <ShareLink path={path + memoFragment(known)} label={share.copyLink} />
          </div>
        )}
      </Card>
    </Section>
  );
}

function Verdict({ matches }: { matches: boolean }) {
  return (
    <p role="status" className={cn("flex items-start gap-2 text-label", matches ? "text-success" : "text-danger")}>
      <Icon icon={matches ? "success" : "alert"} className="shrink-0" />
      {matches ? copy.matches : copy.differs}
    </p>
  );
}

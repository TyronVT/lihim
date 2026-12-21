"use client";

import { useState } from "react";
import { Button, ChoiceCards, Icon } from "@/components";
import { cn } from "@/lib/cn";
import { landingCopy } from "./copy";
import { fakeHash, shortHex } from "./hex";
import styles from "../landing.module.css";

const t = landingCopy.treasury.example;
type Choice = "approve" | "reject";
type Phase = "voting" | "sealed" | "revealed";

/** The other two members have voted already. One approves and one rejects, so the third vote decides. */
const OTHERS: { address: string; choice: Choice }[] = [
  { address: "GC63…72QO", choice: "approve" },
  { address: "GDQW…LJPV", choice: "reject" },
];
const YOU = "GDMJ…5MIY";
// The same text on the server and in the browser.
const FIELD = Array.from({ length: 48 }, (_, i) => `0x${fakeHash(`commitment:${i}`)}`).join(" ");
const commitment = (who: string, choice: Choice) => shortHex(fakeHash(`proposal:3:${who}:${choice}`));

/**
 * A payment with a sealed vote: choose, seal, reveal. It shows what the chain shows at each step:
 * who voted is public all the time, and each choice only after the reveal.
 */
export function ExampleProposal() {
  const [choice, setChoice] = useState<Choice | null>(null);
  const [phase, setPhase] = useState<Phase>("voting");
  const approvals = OTHERS.filter((m) => m.choice === "approve").length + (choice === "approve" ? 1 : 0);
  const approved = approvals >= 2;
  const status =
    phase === "voting" ? t.status.voting : phase === "sealed" ? t.status.sealed : approved ? t.status.approved : t.status.rejected;

  return (
    <div className="relative isolate overflow-hidden rounded-lg border border-border bg-surface p-4 sm:p-10">
      <div className={styles.field} aria-hidden="true">
        {FIELD}
      </div>
      <section aria-labelledby="example-proposal" className="rounded-lg border border-border bg-bg p-4 shadow-raised sm:p-6">
        <p className="text-label text-text-3">{t.title}</p>
        <h3 id="example-proposal" className="mt-1 text-heading text-balance text-text-1">
          {t.payment}
        </h3>
        <p className="mt-1 text-label text-text-2">{t.rule}</p>

        <ul aria-label={t.votesLabel} className="mt-4 divide-y divide-border border-y border-border">
          {OTHERS.map((m) => (
            <Voter key={m.address} address={m.address} choice={m.choice} revealed={phase === "revealed"} />
          ))}
          <Voter address={YOU} you choice={phase === "voting" ? null : choice} revealed={phase === "revealed"} />
        </ul>

        {phase === "voting" && (
          <ChoiceCards
            className="mt-4"
            value={choice}
            onValueChange={setChoice}
            labelledBy="example-proposal"
            options={[
              { value: "approve", label: t.approve, icon: "approve" },
              { value: "reject", label: t.reject, icon: "reject" },
            ]}
          />
        )}

        <p aria-live="polite" className="mt-4 flex gap-2 text-label text-text-2">
          {phase === "revealed" && (
            <Icon icon={approved ? "success" : "reject"} className={cn("shrink-0", approved ? "text-success" : "text-text-3")} />
          )}
          <span>{status}</span>
        </p>

        <div className="mt-4">
          {phase === "voting" ? (
            <Button variant="secondary" icon="seal" aria-disabled={choice === null || undefined} onClick={() => choice && setPhase("sealed")}>
              {t.seal}
            </Button>
          ) : phase === "sealed" ? (
            <Button variant="secondary" icon="reveal" onClick={() => setPhase("revealed")}>
              {t.reveal}
            </Button>
          ) : (
            <Button
              variant="secondary"
              icon="retry"
              onClick={() => {
                setChoice(null);
                setPhase("voting");
              }}
            >
              {t.again}
            </Button>
          )}
        </div>
      </section>
    </div>
  );
}

/** One member: the address, and the vote as the chain shows it now. */
function Voter({ address, you, choice, revealed }: { address: string; you?: boolean; choice: Choice | null; revealed: boolean }) {
  const sealed = choice !== null && !revealed;
  return (
    <li className="flex min-h-12 items-center gap-3 py-2 text-label">
      <span className="font-mono text-mono text-text-1">{address}</span>
      {you && <span className="text-text-3">{t.you}</span>}
      <span className="ml-auto flex items-center gap-2 text-right">
        {choice === null ? (
          <span className="text-text-3">{t.notYet}</span>
        ) : sealed ? (
          <>
            <span className="sr-only">{t.sealedLabel}</span>
            <span aria-hidden className={cn(styles.value, "px-1 font-mono text-mono")} data-hidden="true">
              {commitment(address, choice)}
            </span>
            <Icon icon="seal" className="shrink-0 text-text-2" />
          </>
        ) : (
          <>
            <span className="text-text-1">{choice === "approve" ? t.approve : t.reject}</span>
            <Icon icon={choice} className={cn("shrink-0", choice === "approve" ? "text-success" : "text-text-3")} />
          </>
        )}
      </span>
    </li>
  );
}

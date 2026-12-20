"use client";

import { useState } from "react";
import { OptionGroup } from "@/components";
import { fakeHash } from "./hex";
import { landingCopy } from "./copy";
import styles from "../landing.module.css";

const t = landingCopy.example;
const OPTIONS = t.options.map((label, value) => ({ label, value }));
// The same text on the server and in the browser.
const FIELD = Array.from({ length: 48 }, (_, i) => `0x${fakeHash(`field:${i}`)}`).join(" ");

/** The real answer control on a field of commitments: people are there, and nobody can see who. */
export function ExamplePoll() {
  const [answer, setAnswer] = useState<number | null>(null);
  return (
    <div className="relative isolate overflow-hidden rounded-lg border border-border bg-surface p-4 sm:p-10">
      <div className={styles.field} aria-hidden="true">
        {FIELD}
      </div>
      <section aria-labelledby="example-question" className="rounded-lg border border-border bg-bg p-4 shadow-raised sm:p-6">
        <p className="text-label text-text-3">{t.title}</p>
        <h2 id="example-question" className="mt-1 text-heading text-balance text-text-1">
          {t.question}
        </h2>
        <div className="mt-4">
          <OptionGroup options={OPTIONS} value={answer} onSelect={setAnswer} labelledBy="example-question" />
        </div>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-t border-border pt-4 text-label *:odd:text-text-2 *:even:text-right *:even:text-text-1">
          <dt>{t.yours}</dt>
          <dd aria-live="polite">{answer === null ? t.none : t.options[answer]}</dd>
          <dt>{t.admin}</dt>
          <dd>{t.adminSees}</dd>
          <dt>{t.public}</dt>
          <dd>{t.publicSees}</dd>
        </dl>
      </section>
    </div>
  );
}

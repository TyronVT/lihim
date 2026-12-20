"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Icon, SegmentedControl } from "@/components";
import { cn } from "@/lib/cn";
import styles from "../landing.module.css";
import { landingCopy } from "./copy";
import { fakeHash, shortHex } from "./hex";

/*
 * A Semaphore V4 proof, acted out on an 8-member group (depth-3 LeanIMT). Values are stand-ins
 * (see ./hex), but the shape is real: the same identity and poll always give the same nullifier,
 * so a second answer is rejected; a new poll gives an unrelated one.
 */

const t = landingCopy.demo;

const LEAVES = 8;
const DEPTH = 3;
const W = 400;
const LEAF_Y = 236;
const LEVEL_GAP = 66;

type Phase = "idle" | "climbing" | "proving" | "accepted" | "rejected";
type View = "device" | "chain";
type Scope = "12" | "13";
type Choice = "yes" | "no";

function nodeX(level: number, index: number) {
  const span = W / (LEAVES >> level);
  return span * index + span / 2;
}
function nodeY(level: number) {
  return LEAF_Y - level * LEVEL_GAP;
}

const commitments = Array.from({ length: LEAVES }, (_, i) => fakeHash(`commitment:${i}`));
const root = fakeHash(`root:${commitments.join("")}`);

export function ProofDemo() {
  const [you, setYou] = useState(5);
  const [scope, setScope] = useState<Scope>("12");
  const [choice, setChoice] = useState<Choice>("yes");
  const [view, setView] = useState<View>("device");
  const [phase, setPhase] = useState<Phase>("idle");
  const [step, setStep] = useState(-1);
  const used = useRef(new Set<string>());
  const timers = useRef<number[]>([]);

  const secret = fakeHash(`secret:${you}`);
  const nullifier = fakeHash(`nullifier:${scope}:${secret}`);
  const signals = useMemo(
    () => ({
      root,
      nullifier,
      message: `00${fakeHash(`message:${choice}`).slice(2)}`,
      scope: `00${fakeHash(`scope:${scope}`).slice(2)}`,
      points: Array.from({ length: 8 }, (_, i) => fakeHash(`pi:${nullifier}:${choice}:${i}`)),
    }),
    [nullifier, choice, scope],
  );

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const busy = phase === "climbing" || phase === "proving";
  const shown = phase !== "idle";

  function prove() {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setPhase("climbing");
    setStep(0);
    for (let s = 1; s <= DEPTH; s++) {
      timers.current.push(window.setTimeout(() => setStep(s), s * 380));
    }
    timers.current.push(window.setTimeout(() => setPhase("proving"), DEPTH * 380 + 300));
    timers.current.push(
      window.setTimeout(
        () => {
          if (used.current.has(nullifier)) {
            setPhase("rejected");
          } else {
            used.current.add(nullifier);
            setPhase("accepted");
          }
        },
        DEPTH * 380 + 1300,
      ),
    );
  }

  function newMember() {
    timers.current.forEach(clearTimeout);
    let next = you;
    while (next === you) next = Math.floor(Math.random() * LEAVES);
    setYou(next);
    setPhase("idle");
    setStep(-1);
  }

  // Path from your leaf to the root, and the sibling at each level (the Merkle proof).
  const path = Array.from({ length: DEPTH + 1 }, (_, l) => you >> l);
  const onPath = (level: number, index: number) =>
    view === "device" && step >= level && path[level] === index;
  const isSibling = (level: number, index: number) =>
    view === "device" && step >= 0 && level < DEPTH && ((you >> level) ^ 1) === index;
  const rootLit = view === "chain" ? shown : step >= DEPTH;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.25fr_1fr]">
      <div className="rounded-lg border border-border bg-surface p-4 shadow-raised sm:p-6">
        <div className="mb-4 flex flex-col gap-3">
          <SegmentedControl
            label={t.view}
            value={view}
            onValueChange={setView}
            options={[
              { value: "device", label: t.device, icon: "passkey" },
              { value: "chain", label: t.chain, icon: "verify" },
            ]}
            className="sm:max-w-80"
          />
          <p className="text-label font-normal text-text-2">{view === "device" ? t.deviceNote : t.chainNote}</p>
        </div>

        <svg viewBox={`0 0 ${W} 280`} className="mx-auto w-full max-w-[480px]" role="img" aria-label={view === "chain" ? t.treeChain : t.treeDevice(you + 1, step >= DEPTH)}>
          {Array.from({ length: DEPTH }, (_, level) =>
            Array.from({ length: LEAVES >> level }, (_, i) => {
              const parent = i >> 1;
              const on = onPath(level, i) && onPath(level + 1, parent);
              return (
                <line
                  key={`e${level}-${i}`}
                  className={styles.edge}
                  data-on={on}
                  x1={nodeX(level, i)}
                  y1={nodeY(level)}
                  x2={nodeX(level + 1, parent)}
                  y2={nodeY(level + 1)}
                />
              );
            }),
          )}
          {Array.from({ length: DEPTH + 1 }, (_, level) =>
            Array.from({ length: LEAVES >> level }, (_, i) => {
              const leaf = level === 0;
              const top = level === DEPTH;
              const r = top ? 22 : leaf ? 18 : 11;
              const mine = leaf && view === "device" && i === you;
              const lit = top ? rootLit : onPath(level, i);
              return (
                <g key={`n${level}-${i}`}>
                  <circle
                    className={styles.node}
                    data-on={lit}
                    data-you={mine}
                    strokeDasharray={isSibling(level, i) ? "3 3" : undefined}
                    cx={nodeX(level, i)}
                    cy={nodeY(level)}
                    r={r}
                  />
                  {leaf && (
                    <text className={styles.nodeLabel} x={nodeX(0, i)} y={LEAF_Y + 36} textAnchor="middle">
                      {commitments[i]?.slice(0, 4)}
                    </text>
                  )}
                  {mine && (
                    <text className={styles.nodeLabel} x={nodeX(0, i)} y={LEAF_Y + 4} textAnchor="middle" style={{ fill: "var(--primary-fg)" }}>
                      {t.you}
                    </text>
                  )}
                  {top && (
                    <text className={styles.nodeLabel} x={nodeX(level, i)} y={nodeY(level) + 4} textAnchor="middle">
                      {t.root}
                    </text>
                  )}
                </g>
              );
            }),
          )}
        </svg>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <SegmentedControl
            label={t.answer}
            value={choice}
            onValueChange={setChoice}
            options={[
              { value: "yes", label: t.yes, icon: "check" },
              { value: "no", label: t.no, icon: "close" },
            ]}
            disabled={busy}
          />
          <SegmentedControl
            label={t.poll}
            value={scope}
            onValueChange={(v) => {
              setScope(v);
              setPhase("idle");
              setStep(-1);
            }}
            options={[
              { value: "12", label: t.pollName("12"), icon: "poll" },
              { value: "13", label: t.pollName("13"), icon: "poll" },
            ]}
            disabled={busy}
          />
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <Button
            variant="secondary"
            size="large"
            onClick={prove}
            loading={busy}
            loadingLabel={phase === "climbing" ? t.climbing : t.proving}
            icon="verified"
          >
            {phase === "accepted" || phase === "rejected" ? t.again : t.prove}
          </Button>
          <Button variant="ghost" size="large" onClick={newMember} disabled={busy} icon="switchAccount">
            {t.other}
          </Button>
        </div>

        <p role="status" className="mt-4 flex min-h-12 items-start gap-2 text-body text-text-1">
          {phase === "accepted" && <Icon icon="success" className="mt-0.5 shrink-0 text-success" />}
          {phase === "rejected" && <Icon icon="reject" className="mt-0.5 shrink-0 text-danger" />}
          {t.status[phase]}
        </p>
      </div>

      <div className="flex flex-col gap-4">
        <Panel
          title={t.publicTitle}
          caption={t.publicCaption}
        >
          <Signal name="merkleTreeRoot" value={signals.root} shown={shown} />
          <Signal name="nullifier" value={signals.nullifier} shown={shown} note="Poseidon(scope, secret)" />
          <Signal name="hash(message)" value={signals.message} shown={shown} note={t.yourAnswer(t[choice])} />
          <Signal name="hash(scope)" value={signals.scope} shown={shown} note={t.pollName(scope)} />
          <div className="pt-2">
            <dt className="text-caption text-text-3">{t.points}</dt>
            <dd className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-mono text-text-2 tabular sm:grid-cols-4">
              {signals.points.map((p, i) => (
                <span
                  key={i}
                  className={styles.value}
                  aria-hidden={!shown || phase === "climbing"}
                  data-hidden={!shown || phase === "climbing"}
                >
                  {shortHex(p, 3, 3)}
                </span>
              ))}
            </dd>
          </div>
        </Panel>

        <Panel
          title={t.privateTitle}
          caption={view === "device" ? t.privateDevice : t.privateChain}
        >
          <Signal name="secretScalar" value={secret} shown={view === "device"} />
          <Signal name="leaf index" value={null} text={String(you)} shown={view === "device"} />
          <Signal
            name="siblings"
            value={null}
            text={t.siblings(DEPTH)}
            shown={view === "device"}
          />
        </Panel>
        <p className="text-caption text-text-3">
          {t.standIn}
        </p>
      </div>
    </div>
  );
}

function Panel({ title, caption, children }: { title: string; caption: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-border bg-surface p-4 shadow-raised">
      <h3 className="text-heading">{title}</h3>
      <p className="mt-1 text-label font-normal text-text-2">{caption}</p>
      <dl className="mt-3 flex flex-col gap-2">{children}</dl>
    </section>
  );
}

function Signal({
  name,
  value,
  text,
  shown,
  note,
}: {
  name: string;
  value: string | null;
  text?: string;
  shown: boolean;
  note?: string;
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
      <dt className="font-mono text-mono text-text-2">{name}</dt>
      <dd className="flex items-baseline gap-2">
        {note && shown && <span className="hidden text-caption text-text-3 sm:inline">{note}</span>}
        <span
          aria-hidden={!shown}
          data-hidden={!shown}
          className={cn(styles.value, "font-mono text-mono text-text-1 tabular")}
        >
          {value ? shortHex(value, 6, 4) : text}
        </span>
        {!shown && <span className="sr-only">{t.hidden}</span>}
      </dd>
    </div>
  );
}

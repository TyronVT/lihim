import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Button, Icon, Illustration, InfoLink, Lockup, OverflowMenu, type IconName, type OverflowMenuItem } from "@/components";
import { Link } from "@/components/link";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { APP_HOME, INFO, INFO_LIMITS, INFO_PRIVACY, LANDING } from "@/lib/routes";
import { treasuryCopy } from "@/lib/treasury/copy";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { landingCopy as t } from "./_components/copy";
import { ExamplePoll } from "./_components/example-poll";
import { ExampleProposal } from "./_components/example-proposal";
import { OpenInBar } from "./_components/open-in-bar";
import { ProofDemo } from "./_components/proof-demo";
import styles from "./landing.module.css";

export const metadata: Metadata = {
  title: { absolute: `${copy.brand.name}: ${copy.brand.tagline}` },
  description: t.description,
};

const WRAP = "mx-auto w-full max-w-desk px-gutter-safe lg:px-8";
/** The two buttons of the hero and of the end: one above the other on a phone, then each as wide as its words. */
const ACTIONS = "mt-8 flex w-full max-w-[420px] flex-col gap-3 sm:w-auto sm:max-w-none sm:flex-row";
const ACTION = "sm:w-auto sm:px-6 sm:whitespace-nowrap";
const HERO_OPEN = "open-lihim";

export default function WelcomePage() {
  return (
    <>
      <a
        href="#main"
        className="sr-only rounded-md bg-surface-raised px-4 py-3 text-label text-text-1 shadow-raised focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50"
      >
        {copy.shell.skipToContent}
      </a>
      <TopBar />
      <main id="main">
        <section aria-labelledby="hero-title">
          <div
            className={cn(
              WRAP,
              "grid grid-cols-1 items-center gap-12 pt-8 pb-14 sm:pt-16 sm:pb-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,480px)] lg:gap-16 lg:pt-20 lg:pb-24",
            )}
          >
            <div className="flex flex-col items-start">
              <h1 id="hero-title" className={styles.display}>
                {t.hero.before} <span className={styles.veil}>{t.hero.veiled}</span> {t.hero.after}
              </h1>
              <p className={cn(styles.lede, "mt-5 max-w-[48ch] text-text-2")}>{t.hero.lede}</p>
              <div className={ACTIONS}>
                <Button asChild icon="arrowRight" className={ACTION}>
                  <Link id={HERO_OPEN} href={APP_HOME}>
                    {t.open}
                  </Link>
                </Button>
                <Button asChild variant="secondary" size="large" icon="verified" className={ACTION}>
                  <a href="#zk">{t.hero.proof}</a>
                </Button>
              </div>
              <a
                href="#treasury"
                className="mt-6 -ml-1 inline-flex min-h-11 items-center gap-2 rounded-md px-1 text-label text-text-2 pressable-row hover:text-text-1"
              >
                <Icon icon="treasury" className="shrink-0" />
                {t.hero.treasury}
                <Icon icon="arrowDown" size={16} className="shrink-0" />
              </a>
            </div>
            <ExamplePoll />
          </div>
        </section>

        <Section id="problem" title={t.compare.title}>
          <Comparison />
        </Section>

        <Section id="how" title={t.how.title} intro={t.how.intro}>
          <ol className="mt-10 grid lg:grid-cols-5">
            {t.how.steps.map((s, i) => (
              <li key={s.title} className="relative flex gap-4 pb-8 last:pb-0 lg:flex-col lg:pr-6 lg:pb-0">
                {i < t.how.steps.length - 1 && (
                  <span
                    aria-hidden
                    className="absolute top-11 bottom-0 left-[21px] w-px bg-border lg:top-[21px] lg:right-0 lg:bottom-auto lg:left-11 lg:h-px lg:w-auto"
                  />
                )}
                <span className="relative flex size-11 shrink-0 items-center justify-center rounded-full border border-border-control">
                  <Icon icon={s.icon} className="text-text-1" />
                </span>
                <div className="flex flex-col gap-1 lg:mt-1">
                  <h3 className="text-heading text-text-1">{s.title}</h3>
                  <p className="max-w-[52ch] text-body text-text-2">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </Section>

        <Section id="zk" title={t.proof.title} intro={t.proof.intro}>
          <div className="mt-10">
            <ProofDemo />
          </div>

          <div className="mt-12 grid gap-8 md:grid-cols-2">
            <Honest tone="yes" title={t.proof.doesTitle} items={t.proof.does} />
            <Honest tone="no" title={t.proof.doesNotTitle} items={t.proof.doesNot} />
          </div>

          <h3 className="mt-14 text-title text-text-1">{t.proof.algorithmTitle}</h3>
          <p className="mt-2 max-w-[68ch] text-body text-text-2">{t.proof.algorithmIntro}</p>
          <ol className="mt-6 divide-y divide-border rounded-lg border border-border bg-surface">
            {t.proof.algorithm.map((a, i) => (
              <li key={a.title}>
                <details className="group">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center gap-4 px-4 pressable-row hover:bg-surface-tint sm:px-6 [&::-webkit-details-marker]:hidden">
                    <span className="w-4 text-label text-text-3 tabular">{i + 1}</span>
                    <h4 className="min-w-0 flex-1 text-body font-semibold text-text-1">{a.title}</h4>
                    <Icon
                      icon="chevronDown"
                      className="shrink-0 text-text-3 transition-transform duration-appear ease-appear group-open:rotate-180"
                    />
                  </summary>
                  <div className="grid gap-4 px-4 pt-1 pb-5 sm:px-6 lg:grid-cols-2 lg:gap-8 lg:pl-14">
                    <p className="text-body text-text-2">{a.body}</p>
                    <pre className="min-w-0 rounded-sm border border-border bg-bg p-3 font-mono text-mono whitespace-pre-wrap wrap-anywhere text-text-1">
                      {a.math}
                    </pre>
                  </div>
                </details>
              </li>
            ))}
          </ol>
        </Section>

        <Section id="treasury" title={t.treasury.title} intro={t.treasury.intro}>
          <div className="mt-10 grid items-start gap-12 lg:grid-cols-[minmax(0,480px)_minmax(0,1fr)] lg:gap-16">
            <ExampleProposal />
            <Steps steps={t.treasury.steps} />
          </div>
          <div className="mt-12 grid gap-8 md:grid-cols-2">
            <Honest tone="yes" title={t.treasury.doesTitle} items={t.treasury.does} />
            <Honest tone="no" title={t.treasury.doesNotTitle} items={t.treasury.doesNot} />
          </div>
          <div className={ACTIONS}>
            <Button asChild variant="secondary" size="large" icon="treasury" className={ACTION}>
              <Link href={treasuryRoutes.start}>{t.treasury.open}</Link>
            </Button>
            <Button asChild variant="ghost" size="large" icon="info" className={ACTION}>
              <Link href={INFO_LIMITS}>{treasuryCopy.limits.title}</Link>
            </Button>
          </div>
        </Section>

        <Section id="stack" title={t.technology.title}>
          <dl className="mt-8 divide-y divide-border border-y border-border">
            {t.technology.layers.map((g) => (
              <div key={g.title} className="grid gap-x-8 gap-y-1 py-4 md:py-5 md:grid-cols-[220px_1fr]">
                <dt className="flex items-center gap-3 self-start text-heading text-text-1">
                  <Icon icon={g.icon} className="shrink-0 text-text-2" />
                  {g.title}
                </dt>
                <dd className="max-w-[72ch] text-body text-text-2">
                  <span className="block max-md:hidden">{g.blurb}</span>
                  <span className="block text-label font-normal md:mt-1 md:text-text-3">{g.items.join(", ")}</span>
                </dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section id="rules" title={t.rules.title}>
          <ul className="mt-8 grid gap-8 md:grid-cols-3">
            {t.rules.items.map((r) => (
              <li key={r.title} className="flex flex-col gap-2">
                <Icon icon="close" size={24} className="text-text-3" />
                <h3 className="text-heading text-text-1">{r.title}</h3>
                <p className="text-body text-text-2">{r.body}</p>
              </li>
            ))}
          </ul>
        </Section>

        <section aria-labelledby="last-title" className="border-t border-border">
          <div className={cn(WRAP, "flex flex-col items-center py-16 text-center sm:py-24")}>
            <Illustration name="verified" size={96} />
            <h2 id="last-title" className={cn(styles.h2, "mt-6 max-w-[20ch]")}>
              {t.last.title}
            </h2>
            <p className={cn(styles.lede, "mt-4 max-w-[48ch] text-text-2")}>{t.last.body}</p>
            <div className={ACTIONS}>
              <Button asChild icon="createGroup" className={ACTION}>
                <Link href="/groups/new">{t.last.cta}</Link>
              </Button>
              <Button asChild variant="secondary" size="large" icon="anonymous" className={ACTION}>
                <Link href={INFO_PRIVACY}>{copy.common.privacyLink}</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}

const MENU: OverflowMenuItem[] = [
  { label: t.nav.how, icon: "list", href: "#how" },
  { label: t.nav.proof, icon: "verified", href: "#zk" },
  { label: t.nav.technology, icon: "info", href: "#stack" },
  { label: t.nav.treasury, icon: "treasury", href: "#treasury" },
  { label: copy.shell.info, icon: "info", href: INFO },
];

function TopBar() {
  const link = "inline-flex min-h-11 items-center rounded-md px-3 whitespace-nowrap pressable-row hover:text-text-1";
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg pt-[env(safe-area-inset-top)]">
      <div className={cn(WRAP, "flex min-h-14 items-center gap-2 lg:min-h-16")}>
        <Link href={LANDING} aria-label={t.nav.home} className="mr-auto inline-flex min-h-11 shrink-0 items-center rounded-md pressable-row">
          <Lockup markSize={32} />
        </Link>
        <nav aria-label={t.nav.label} className="-mr-3 hidden items-center text-label text-text-2 min-[72rem]:flex">
          <a href="#how" className={link}>
            {t.nav.how}
          </a>
          <a href="#zk" className={link}>
            {t.nav.proof}
          </a>
          <a href="#stack" className={link}>
            {t.nav.technology}
          </a>
          <a href="#treasury" className={link}>
            {t.nav.treasury}
          </a>
          <InfoLink />
        </nav>
        <OpenInBar heroId={HERO_OPEN} />
        <OverflowMenu icon="menu" label={copy.shell.menu} items={MENU} className="-mr-3 min-[72rem]:hidden" />
      </div>
    </header>
  );
}

function Section({ id, title, intro, children }: { id: string; title: string; intro?: string; children: ReactNode }) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="-scroll-mt-4 border-t border-border py-14 sm:py-20 lg:py-24"
    >
      <div className={WRAP}>
        <h2 id={`${id}-title`} className={cn(styles.h2, "max-w-[24ch]")}>
          {title}
        </h2>
        {intro && <p className={cn(styles.lede, "mt-4 max-w-[64ch] text-text-2")}>{intro}</p>}
        {children}
      </div>
    </section>
  );
}

/** On a phone the three answers are icons in narrow columns, so that Lihim stays in view. */
function Comparison() {
  const c = t.compare;
  const ours = c.columns.length - 1;
  return (
    <div className="mt-8 overflow-hidden rounded-lg border border-border bg-surface shadow-raised sm:mt-10">
      <table className="w-full table-fixed text-left text-label">
        <caption className="sr-only">{c.caption}</caption>
        <colgroup>
          <col />
          {/* On a phone as wide as "Anonymous". The others are short. */}
          {c.columns.map((name, i) => (
            <col key={name} className={cn("sm:w-[20%]", i === 0 ? "w-[4.75rem]" : "w-[3.5rem]")} />
          ))}
        </colgroup>
        <thead>
          <tr className="border-b border-border text-text-2">
            <th scope="col" className="px-4 py-3 font-medium">
              {c.need}
            </th>
            {c.columns.map((name, i) => (
              <th
                key={name}
                scope="col"
                className={cn("px-0.5 py-3 text-center text-caption font-medium sm:px-4 sm:text-left sm:text-label", i === ours && "bg-surface-raised font-semibold text-text-1")}
              >
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {c.rows.map((row) => (
            <tr key={row.need}>
              <th scope="row" className="px-4 py-3 font-normal text-text-1 sm:py-4">
                {row.need}
              </th>
              {row.cells.map((ok, i) => (
                <td key={i} className={cn("px-0.5 py-3 sm:px-4", i === ours && "bg-surface-raised")}>
                  <span className={cn("flex items-center justify-center gap-2 sm:justify-start", ok ? "text-text-1" : "text-text-3")}>
                    <Icon icon={ok ? "check" : "close"} className={cn("shrink-0", ok && i === ours && "text-success")} />
                    <span className="max-sm:sr-only">{ok ? c.yes : c.no}</span>
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Steps down a line: the icon in a ring, and the words beside it. */
function Steps({ steps }: { steps: { icon: IconName; title: string; body: string }[] }) {
  return (
    <ol className="grid">
      {steps.map((s, i) => (
        <li key={s.title} className="relative flex gap-4 pb-8 last:pb-0">
          {i < steps.length - 1 && <span aria-hidden className="absolute top-11 bottom-0 left-[21px] w-px bg-border" />}
          <span className="relative flex size-11 shrink-0 items-center justify-center rounded-full border border-border-control">
            <Icon icon={s.icon} className="text-text-1" />
          </span>
          <div className="flex flex-col gap-1 pt-2.5">
            <h3 className="text-heading text-text-1">{s.title}</h3>
            <p className="max-w-[56ch] text-body text-text-2">{s.body}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function Honest({ tone, title, items }: { tone: "yes" | "no"; title: string; items: string[] }) {
  return (
    <div>
      <h3 className="text-heading text-text-1">{title}</h3>
      <ul className="mt-4 flex flex-col gap-3">
        {items.map((item) => (
          <li key={item} className="flex gap-3 text-body text-text-2">
            <Icon icon={tone === "yes" ? "check" : "minus"} className={cn("mt-0.5 shrink-0", tone === "yes" ? "text-success" : "text-text-3")} />
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Footer() {
  return (
    <footer className="border-t border-border pb-[env(safe-area-inset-bottom)]">
      <div className={cn(WRAP, "flex flex-col gap-8 py-10 md:flex-row md:items-start md:justify-between")}>
        <Lockup markSize={32} tagline={copy.brand.tagline} />
        <div className="flex max-w-[52ch] flex-col items-start gap-3 text-label font-normal text-text-2">
          <p>{t.footer.status}</p>
        </div>
      </div>
    </footer>
  );
}

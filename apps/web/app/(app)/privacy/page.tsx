import type { Metadata } from "next";
import { Card, HIDE_IN_SHELL_LG, Icon, Panel, Screen, Section, SmallGroupWarning } from "@/components";
import { Link } from "@/components/link";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { PrivacyBar, PrivacyHeader } from "./_components/privacy-bar";

export const metadata: Metadata = { title: copy.privacy.title };

/**
 * L8 — Who can see what (UC02). Static explainer, so a server component. The theme picker moved
 * to L10 Settings (R12). ≥ lg: app shell when signed in, focused shell when not (the auth gate
 * decides); 640 reading column; the ShellHeader band holds Back, the h1 and intro; the three "who sees
 * what" rows become three columns, icon on top.
 */
export default function PrivacyPage() {
  return (
    <>
      <PrivacyBar />
      <Screen width="reading" header={<PrivacyHeader />}>
        <p className={cn("text-body text-text-2", HIDE_IN_SHELL_LG)}>{copy.privacy.intro}</p>

        <Card className="p-0">
          <ul className="divide-y divide-border lg:grid lg:grid-cols-3 lg:divide-x lg:divide-y-0">
            {copy.privacy.rows.map((row) => (
              <li key={row.who} className="flex items-start gap-3 p-card lg:flex-col lg:p-6">
                <Icon icon={row.icon} size={24} className="shrink-0 text-text-2" />
                <div className="flex min-w-0 flex-col gap-1">
                  <h2 className="text-heading text-text-1">
                    {row.who} <span className="font-normal text-text-2">{row.sees}</span>
                  </h2>
                  <p className="text-body text-text-2">{row.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Section title={copy.privacy.smallGroupTitle}>
          <SmallGroupWarning />
          <p className="text-body text-text-2">{copy.privacy.smallGroupBody}</p>
        </Section>

        <Panel title={copy.privacy.limitsTitle} flush>
          <Facts items={copy.privacy.limits} />
        </Panel>

        <Panel title={copy.privacy.treasury.title} flush>
          <p className="border-b border-border p-card text-body text-text-2">{copy.privacy.treasury.body}</p>
          <Facts items={copy.privacy.treasury.items} />
          <Link
            href={treasuryRoutes.limits}
            className="flex min-h-14 items-center justify-between gap-3 border-t border-border px-card text-label text-text-1 pressable-row hover:bg-surface-tint"
          >
            {copy.privacy.treasury.limitsLink}
            <Icon icon="chevronRight" className="shrink-0 text-text-3" />
          </Link>
        </Panel>
      </Screen>
    </>
  );
}

function Facts({ items }: { items: readonly { title: string; body: string }[] }) {
  return (
    <ul className="divide-y divide-border">
      {items.map((item) => (
        <li key={item.title} className="flex flex-col gap-1 p-card">
          <h3 className="text-body font-semibold text-text-1">{item.title}</h3>
          <p className="text-body text-text-2">{item.body}</p>
        </li>
      ))}
    </ul>
  );
}

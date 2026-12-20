"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { formatAmount } from "@lihim/treasury";
import { Button, Card, Notice, Section } from "@/components";
import { copy } from "@/lib/copy";
import { formatWhen } from "@/lib/format";
import { treasuryCopy } from "@/lib/treasury/copy";
import { describeSettings } from "@/lib/treasury/describe";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { useSavedTreasuries } from "@/lib/treasury/saved";
import { formatDuration, useLedgerNow } from "@/lib/treasury/time";
import { useTreasury } from "@/lib/treasury/treasury-context";
import { useWallet } from "@/lib/treasury/wallet";
import { Address } from "../../_components/address";
import { ShareLink } from "../../_components/share-link";
import { StaleNotice } from "../../_components/stale-notice";
import { TreasuryScreen } from "../../_components/treasury-screen";
import { ActivityList } from "./activity-list";
import { ProposalList } from "./proposal-list";

const c = treasuryCopy.home;

export function TreasuryHome() {
  const { contractId, status, token, reading, reload } = useTreasury();
  const { config, members, spending } = status;
  const { address } = useWallet();
  const now = useLedgerNow();
  const name = useSavedTreasuries().find(({ id }) => id === contractId)?.name;
  const viewer = address ? { address, isMember: members.includes(address) } : null;
  const unit = (amount: bigint) => `${formatAmount(amount)} ${token.code}`;

  const share = (
    <Section title={c.shareTitle}>
      <p className="text-body text-text-2">{c.shareBody}</p>
      <ShareLink path={treasuryRoutes.home(contractId)} label={treasuryCopy.start.copyLink} />
    </Section>
  );
  // The members of a new treasury do not have its link yet, so the link comes first.
  const isNew = status.proposalCount === 0n;

  return (
    <TreasuryScreen
      title={name || treasuryCopy.area.title}
      back={{ href: treasuryRoutes.start, label: treasuryCopy.start.savedTitle }}
    >
      <StaleNotice />
      {isNew && share}
      <Section
        title={c.balance}
        action={
          <Button variant="ghost" block={false} icon="retry" onClick={reload} loading={reading} loadingLabel={copy.common.loading}>
            {c.refresh}
          </Button>
        }
      >
        <Card className="flex flex-col gap-4">
          <p className="text-display break-words text-text-1 tabular">{unit(status.balance)}</p>
          <dl className="flex flex-col">
            {token.issuer && (
              <Fact label={c.issuer(token.code)}>
                <Address value={token.issuer} />
              </Fact>
            )}
            <Fact label={c.contract}>
              <Address value={contractId} />
            </Fact>
          </dl>
          <div className="flex flex-col gap-3 md:flex-row">
            {viewer?.isMember !== false && (
              <Button asChild>
                <Link href={treasuryRoutes.proposePayment(contractId)}>{c.proposePayment}</Link>
              </Button>
            )}
            <Button asChild variant="secondary">
              <Link href={treasuryRoutes.deposit(contractId)}>{c.deposit}</Link>
            </Button>
          </div>
        </Card>
        {viewer?.isMember === false && <Notice title={c.notMemberTitle}>{c.notMemberBody}</Notice>}
      </Section>

      <Section title={c.spendingTitle}>
        <Facts>
          <Fact label={c.paid}>{unit(spending.paid)}</Fact>
          <Fact label={c.remaining}>{unit(spending.remaining)}</Fact>
          <Fact label={c.periodEnds}>
            {now !== null && now >= spending.period_end
              ? c.periodOver
              : `${formatWhen(Number(spending.period_end) * 1000)}${now === null ? "" : ` (${c.left(formatDuration(spending.period_end - now, 2))})`}`}
          </Fact>
        </Facts>
        <p className="text-caption text-text-3">{treasuryCopy.proposal.timeZone}</p>
      </Section>

      <Section title={c.proposalsTitle}>
        <ProposalList viewer={viewer} now={now} />
      </Section>

      <Section title={c.membersTitle(members.length)}>
        <Card className="py-1">
          <ul className="divide-y divide-border">
            {members.map((member) => (
              <li key={member} className="py-1">
                <Address value={member} you={member === address} />
              </li>
            ))}
          </ul>
        </Card>
      </Section>

      <Section title={c.settingsTitle}>
        <Facts>
          {describeSettings(config, members.length, token.code).map(({ key, label, value }) => (
            <Fact key={key} label={label}>
              {value}
            </Fact>
          ))}
        </Facts>
        {viewer?.isMember !== false && (
          <Button asChild variant="secondary">
            <Link href={treasuryRoutes.proposeSettings(contractId)}>{c.proposeSettings}</Link>
          </Button>
        )}
      </Section>

      <Section title={treasuryCopy.history.title}>
        <ActivityList />
        <p className="text-caption text-text-3">{treasuryCopy.proposal.timeZone}</p>
      </Section>

      {!isNew && share}
    </TreasuryScreen>
  );
}

function Facts({ children }: { children: ReactNode }) {
  return (
    <Card className="py-1">
      <dl className="divide-y divide-border">{children}</dl>
    </Card>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 py-2">
      <dt className="text-label text-text-2">{label}</dt>
      <dd className="text-body break-words text-text-1 tabular">{children}</dd>
    </div>
  );
}

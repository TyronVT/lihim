"use client";

import type { ReactNode } from "react";
import { formatAmount } from "@lihim/treasury";
import { Amount, Button, Card, Notice, Panel } from "@/components";
import { Link } from "@/components/link";
import { formatWhen } from "@/lib/format";
import { treasuryCopy } from "@/lib/treasury/copy";
import { describeSettings } from "@/lib/treasury/describe";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { formatDuration, useLedgerNow } from "@/lib/treasury/time";
import { useTreasury } from "@/lib/treasury/treasury-context";
import { useWallet } from "@/lib/treasury/wallet";
import { Address, AddressRow } from "../../_components/address";
import { RefreshButton } from "../../_components/refresh-button";
import { ShareLink } from "../../_components/share-link";
import { StaleNotice } from "../../_components/stale-notice";
import { TreasuryScreen } from "../../_components/treasury-screen";
import { WalletButton } from "../../_components/wallet-button";
import { ActivityList } from "./activity-list";
import { ProposalList, TaskList, useProposals } from "./proposal-list";
import { useHomeTitle } from "./use-home-title";
import { useShown } from "./use-shown";

const c = treasuryCopy.home;

export function TreasuryHome() {
  const { contractId, status, token, reading, reload } = useTreasury();
  const { config, members, spending, balance } = status;
  const { signer } = useWallet();
  const now = useLedgerNow();
  const isMember = signer !== null && members.includes(signer.address);
  const proposals = useProposals(signer && { address: signer.address, isMember }, now);
  // The members of a new treasury do not have its link yet, so the link is the next thing to do.
  const isNew = status.proposalCount === 0n;
  // One filled button: what waits for the account, else the next thing that it can start.
  const free = proposals.idle && proposals.tasks.length === 0;
  const size = proposals.tasks.length > 0 ? "default" : "large";

  const share = (
    <Panel title={c.shareTitle}>
      <div className="flex flex-col gap-3">
        <p className="text-label text-text-2">{c.shareBody}</p>
        <ShareLink path={treasuryRoutes.home(contractId)} label={treasuryCopy.start.copyLink} />
        <dl className="-mb-2">
          <Fact label={c.contract}>
            <Address value={contractId} />
          </Fact>
        </dl>
      </div>
    </Panel>
  );

  return (
    <TreasuryScreen
      title={useHomeTitle(contractId)}
      back={{ href: treasuryRoutes.start, label: treasuryCopy.start.savedTitle }}
      action={<RefreshButton onClick={reload} loading={reading} />}
      width="full"
      rail={
        <>
          <Panel title={c.spendingTitle}>
            <dl className="-my-2 divide-y divide-border">
              <Fact label={c.remaining}>
                <Amount value={formatAmount(spending.remaining)} unit={token.code} />
              </Fact>
              <Fact label={c.paid}>
                <Amount value={formatAmount(spending.paid)} unit={token.code} />
              </Fact>
              <Fact label={c.periodEnds}>
                {now !== null && now >= spending.period_end ? (
                  c.periodOver
                ) : (
                  <>
                    {formatWhen(Number(spending.period_end) * 1000)}
                    {now !== null && (
                      <span className="block text-caption text-text-2">{c.left(formatDuration(spending.period_end - now, 2))}</span>
                    )}
                  </>
                )}
              </Fact>
            </dl>
          </Panel>

          <Members members={members} address={signer?.address} />

          <Panel title={c.settingsTitle}>
            <dl className="-my-2 divide-y divide-border">
              {describeSettings(config, members.length, token.code).map(({ key, label, value }) => (
                <Fact key={key} label={label}>
                  {value}
                </Fact>
              ))}
            </dl>
            {isMember && (
              <Button asChild variant="secondary" icon="settingsChange" className="mt-4">
                <Link href={treasuryRoutes.proposeSettings(contractId)}>{c.proposeSettings}</Link>
              </Button>
            )}
          </Panel>

          {!isNew && share}
        </>
      }
    >
      <StaleNotice />
      <Card className="flex flex-col gap-4 lg:p-6">
        <div className="flex flex-col gap-x-6 gap-y-5 md:flex-row md:flex-wrap md:items-end md:justify-between">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="text-label text-text-2">{c.balance}</h2>
            <p>
              <Amount value={formatAmount(balance)} unit={token.code} size="number" />
            </p>
          </div>
          {signer ? (
            // On a phone the main button is on top, on a wide screen it is on the right.
            <div className="flex flex-col-reverse gap-3 md:flex-row md:*:w-auto">
              <Button asChild variant={free && (isNew || !isMember) ? "primary" : "secondary"} size={size} icon="deposit">
                <Link href={treasuryRoutes.deposit(contractId)}>{c.deposit}</Link>
              </Button>
              {/* Without proposals, this button is in the empty list. */}
              {isMember && !isNew && (
                <Button asChild variant={free ? "primary" : "secondary"} size={size} icon="proposePayment">
                  <Link href={treasuryRoutes.proposePayment(contractId)}>{c.proposePayment}</Link>
                </Button>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="text-label text-text-2">{c.membersOnly}</p>
              <WalletButton />
            </div>
          )}
        </div>
        {token.issuer && (
          <dl className="border-t border-border">
            <Fact label={c.issuer(token.code)}>
              <Address value={token.issuer} />
            </Fact>
          </dl>
        )}
      </Card>
      {signer && !isMember && <Notice title={c.notMemberTitle}>{c.notMemberBody}</Notice>}
      {isNew && share}
      <TaskList tasks={proposals.tasks} now={now} />
      <ProposalList proposals={proposals} now={now} isMember={isMember} />
      <section className="flex flex-col gap-card-gap">
        <h2 className="text-heading text-text-1">{treasuryCopy.history.title}</h2>
        <ActivityList />
        <p className="text-caption text-text-3">{treasuryCopy.proposal.timeZone}</p>
      </section>
    </TreasuryScreen>
  );
}

const FEW_MEMBERS = 6;

function Members({ members, address }: { members: string[]; address: string | undefined }) {
  const { shown, list, show } = useShown<HTMLUListElement>(FEW_MEMBERS);
  // The connected account is first, so that it never hides behind "Show all".
  const sorted = members.toSorted((a, b) => Number(b === address) - Number(a === address));
  return (
    <Panel title={c.membersTitle(members.length)} flush>
      <ul ref={list} className="divide-y divide-border">
        {sorted.slice(0, shown).map((member) => (
          <li key={member}>
            <AddressRow value={member} you={member === address} />
          </li>
        ))}
      </ul>
      {members.length > shown && (
        <div className="border-t border-border p-2">
          <Button variant="ghost" icon="chevronDown" onClick={() => show(members.length)}>
            {c.allMembers(members.length)}
          </Button>
        </div>
      )}
    </Panel>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2">
      <dt className="text-label text-text-2">{label}</dt>
      <dd className="ml-auto min-w-0 text-right text-body wrap-anywhere text-text-1 tabular">{children}</dd>
    </div>
  );
}

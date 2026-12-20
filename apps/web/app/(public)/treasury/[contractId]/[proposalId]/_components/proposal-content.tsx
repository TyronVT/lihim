"use client";

import { Card, Section } from "@/components";
import { treasuryCopy } from "@/lib/treasury/copy";
import { describeSettings } from "@/lib/treasury/describe";
import { stepEnds } from "@/lib/treasury/proposals";
import { settingsDiff } from "@/lib/treasury/settings-diff";
import { useTreasury } from "@/lib/treasury/treasury-context";
import { formatAmount, type ConfigChange, type ProposalState } from "@lihim/treasury";
import { Address } from "../../../_components/address";
import { Fact, Facts } from "./facts";
import { formatDateTime } from "./proposal-steps";

const copy = treasuryCopy.proposal;

/** What the proposal does if the members approve it, and who made it. */
export function ProposalContent({ proposal, address }: { proposal: ProposalState; address: string | null }) {
  const { token } = useTreasury();
  const { kind } = proposal;
  return (
    <Section title={copy.content}>
      <Card className="flex flex-col gap-4">
        {kind.tag === "Payment" ? (
          <p className="text-display break-words text-text-1 tabular">
            {formatAmount(kind.values[0].amount)} {token.code}
          </p>
        ) : (
          <SettingsChange change={kind.values[0]} proposal={proposal} address={address} />
        )}
        <Facts>
          {kind.tag === "Payment" && (
            <Fact label={copy.recipient}>
              <Address value={kind.values[0].recipient} you={kind.values[0].recipient === address} />
            </Fact>
          )}
          <Fact label={copy.proposer}>
            <Address value={proposal.proposer} you={proposal.proposer === address} />
          </Fact>
          <Fact label={copy.created}>{formatDateTime(proposal.created_at)}</Fact>
        </Facts>
      </Card>
    </Section>
  );
}

/**
 * While the proposal is open: old and new values of what changes. When it is closed, the treasury
 * may have other settings than it had then, so there is nothing true to compare with.
 */
function SettingsChange({ change, proposal, address }: { change: ConfigChange; proposal: ProposalState; address: string | null }) {
  const { status, token } = useTreasury();
  const open = stepEnds(proposal) !== null;
  const diff = settingsDiff(status, change, token.code);
  const settings = open ? diff.settings : describeSettings(change.config, change.members.length, token.code);
  const members = open ? diff.members : change.members.map((member) => ({ member }));
  const nothing = settings.length === 0 && members.length === 0;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-body text-text-2">
        {proposal.phase === "Executed"
          ? copy.change.executed
          : !open
            ? copy.change.closed
            : nothing
              ? copy.change.nothing
              : copy.change.open}
      </p>
      <SettingsList settings={settings} members={members} address={address} />
      {open && !nothing && <p className="text-label text-text-2">{copy.change.rest}</p>}
    </div>
  );
}

/** Settings with their old values, and members with what happens to them, if those are given. */
export function SettingsList({
  settings,
  members,
  address,
}: {
  settings: { key: string; label: string; old?: string; value: string }[];
  members: { member: string; change?: "added" | "removed" }[];
  address: string | null;
}) {
  return (
    <>
      {settings.length > 0 && (
        <Facts>
          {settings.map(({ key, label, old, value }) => (
            <Fact key={key} label={label}>
              {old && (
                <span className="block text-label text-text-2">
                  {copy.change.now}: {old}
                </span>
              )}
              <span className="block font-medium">
                {old && `${copy.change.next}: `}
                {value}
              </span>
            </Fact>
          ))}
        </Facts>
      )}
      {members.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-label text-text-2">{copy.change.members}</p>
          <ul>
            {members.map(({ member, change }) => (
              <li key={member} className="flex flex-wrap items-center justify-between gap-x-4">
                <Address value={member} you={member === address} />
                {change && <span className="text-label text-text-1">{copy.change[change]}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

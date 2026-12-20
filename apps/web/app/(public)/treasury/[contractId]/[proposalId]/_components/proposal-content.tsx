"use client";

import { Card, Section } from "@/components";
import { treasuryCopy } from "@/lib/treasury/copy";
import { describeSettings } from "@/lib/treasury/describe";
import { stepEnds } from "@/lib/treasury/proposals";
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
  const today = describeSettings(status.config, status.members.length, token.code);
  const settings = describeSettings(change.config, change.members.length, token.code)
    .map((row, i) => ({ ...row, old: today[i]!.value }))
    .filter((row) => !open || row.value !== row.old);
  const members = open
    ? [
        ...change.members.filter((m) => !status.members.includes(m)).map((m) => ({ member: m, what: copy.change.added })),
        ...status.members.filter((m) => !change.members.includes(m)).map((m) => ({ member: m, what: copy.change.removed })),
      ]
    : change.members.map((m) => ({ member: m, what: null }));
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
      {settings.length > 0 && (
        <Facts>
          {settings.map(({ key, label, old, value }) => (
            <Fact key={key} label={label}>
              {open && (
                <span className="block text-label text-text-2">
                  {copy.change.now}: {old}
                </span>
              )}
              <span className="block font-medium">
                {open && `${copy.change.next}: `}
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
            {members.map(({ member, what }) => (
              <li key={member} className="flex flex-wrap items-center justify-between gap-x-4">
                <Address value={member} you={member === address} />
                {what && <span className="text-label text-text-1">{what}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {open && !nothing && <p className="text-label text-text-2">{copy.change.rest}</p>}
    </div>
  );
}

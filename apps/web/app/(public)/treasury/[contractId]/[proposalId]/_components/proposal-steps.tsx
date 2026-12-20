import { Card, Icon, Section, type IconName } from "@/components";
import { cn } from "@/lib/cn";
import { formatDate, formatTime } from "@/lib/format";
import { treasuryCopy } from "@/lib/treasury/copy";
import { stepEnds } from "@/lib/treasury/proposals";
import { formatDuration } from "@/lib/treasury/time";
import type { ProposalState } from "@lihim/treasury";

const copy = treasuryCopy.proposal;

type Step = keyof typeof copy.steps;
type StepState = keyof typeof copy.stepState;

/** The steps to show for each contract status, and which one is the current or final one. */
const PATHS: Record<ProposalState["phase"], { steps: Step[]; at: Step }> = {
  Voting: { steps: ["voting", "reveal", "delay", "ready", "executed"], at: "voting" },
  Revealing: { steps: ["voting", "reveal", "delay", "ready", "executed"], at: "reveal" },
  Approved: { steps: ["voting", "reveal", "delay", "ready", "executed"], at: "delay" },
  Executable: { steps: ["voting", "reveal", "delay", "ready", "executed"], at: "ready" },
  Executed: { steps: ["voting", "reveal", "delay", "ready", "executed"], at: "executed" },
  Rejected: { steps: ["voting", "reveal", "rejected"], at: "rejected" },
  Cancelled: { steps: ["voting", "reveal", "delay", "cancelled"], at: "cancelled" },
  Expired: { steps: ["voting", "reveal", "delay", "ready", "expired"], at: "expired" },
};

export function formatDateTime(seconds: bigint): string {
  const at = Number(seconds) * 1000;
  return `${formatDate(at)}, ${formatTime(at)}`;
}

/** When a step ends, as the proposal itself says. A step that was cut short has no known end. */
function stepTime(p: ProposalState, step: Step, state: StepState): string | null {
  switch (step) {
    case "voting":
      return copy.until(formatDateTime(p.voting_ends));
    case "reveal":
      // It can be rejected before the reveal time ends, and the proposal does not say when.
      if (p.phase === "Rejected") return null;
      return p.approved_at ? copy.approvedOn(formatDateTime(p.approved_at)) : copy.until(formatDateTime(p.reveal_ends));
    case "delay":
      if (p.phase === "Cancelled") return null;
      return p.executable_from ? copy.until(formatDateTime(p.executable_from)) : copy.lasts(formatDuration(p.execution_delay));
    case "ready":
      if (p.phase === "Executed") return null;
      return p.expires_at && state !== "next"
        ? copy.until(formatDateTime(p.expires_at))
        : copy.lastsAfterDelay(formatDuration(p.expiry));
    default:
      return null;
  }
}

const MARK: Record<StepState, { icon?: IconName; className: string }> = {
  over: { icon: "check", className: "border-border-control text-text-2" },
  current: { icon: "closing", className: "border-text-1 text-text-1" },
  next: { className: "border-border text-text-3" },
  complete: { icon: "check", className: "border-success text-success" },
  stopped: { icon: "close", className: "border-danger text-danger" },
};

export function ProposalSteps({ proposal, now }: { proposal: ProposalState; now: bigint | null }) {
  const isPayment = proposal.kind.tag === "Payment";
  const phase = (!isPayment && copy.changePhases[proposal.phase as keyof typeof copy.changePhases]) || copy.phases[proposal.phase];
  const names = isPayment ? copy.steps : { ...copy.steps, ...copy.changeSteps };
  const { steps, at } = PATHS[proposal.phase];
  const current = steps.indexOf(at);
  const ends = stepEnds(proposal);

  return (
    <Section title={copy.progress}>
      <Card className="flex flex-col gap-4">
        <div role="status" className="flex flex-col gap-1">
          <p className="text-title text-text-1">{phase.title}</p>
          <p className="text-body text-text-2">{phase.body}</p>
        </div>
        <ol className="flex flex-col gap-3">
          {steps.map((step, i) => {
            const state: StepState =
              i < current ? "over" : i > current ? "next" : at === "executed" ? "complete" : ends === null ? "stopped" : "current";
            const mark = MARK[state];
            const time = stepTime(proposal, step, state);
            return (
              <li key={step} aria-current={i === current ? "step" : undefined} className="flex items-start gap-3">
                <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full border", mark.className)}>
                  {mark.icon && <Icon icon={mark.icon} size={14} />}
                </span>
                <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4">
                  <p className={cn("text-body", i === current ? "font-medium text-text-1" : "text-text-2")}>
                    {names[step]}
                    <span className={state === "current" ? "ml-2 text-caption font-medium text-text-2" : "sr-only"}>
                      {" "}
                      {copy.stepState[state]}
                    </span>
                  </p>
                  {time && <p className="text-caption text-text-2 tabular">{time}</p>}
                  {state === "current" && ends !== null && now !== null && (
                    <p className="w-full text-label text-text-1 tabular">
                      {now < ends ? copy.timeLeft(formatDuration(ends - now, 2)) : copy.stepEnded}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
        <p className="text-caption text-text-3">{copy.timeZone}</p>
      </Card>
    </Section>
  );
}

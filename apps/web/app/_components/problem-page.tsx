import type { ReactNode } from "react";
import { Button, FocusedShell, FocusedTopBar, Illustration, Screen } from "@/components";
import { Link } from "@/components/link";
import { copy } from "@/lib/copy";
import { APP_HOME } from "@/lib/routes";

/** Not found, and a page that crashed: the bar, what happened, and the next step. */
export function ProblemPage({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <FocusedShell>
      <FocusedTopBar className="lg:hidden" />
      <Screen width="form" className="min-h-[calc(100dvh-8rem)] items-center justify-center gap-6 text-center">
        <Illustration name="mark" size={96} />
        <div className="flex flex-col gap-2">
          <h1 className="text-title text-balance text-text-1">{title}</h1>
          {body && <p className="text-body text-text-2">{body}</p>}
        </div>
        <div className="flex w-full max-w-xs flex-col gap-3">
          {action}
          <Button asChild variant="secondary" icon="groups">
            <Link href={APP_HOME} data-home-action="">{copy.home.title}</Link>
          </Button>
        </div>
      </Screen>
    </FocusedShell>
  );
}

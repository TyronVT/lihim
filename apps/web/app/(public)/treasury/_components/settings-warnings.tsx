import { Button, Notice } from "@/components";
import { treasuryCopy } from "@/lib/treasury/copy";
import type { SettingsWarning } from "@/lib/treasury/settings";

/** What the group must know before it signs these settings. */
export function SettingsWarnings({ warnings, onAddMe }: { warnings: SettingsWarning[]; /** Puts the connected account in the member list. */ onAddMe?: () => void }) {
  return warnings.map((key) => (
    <Notice
      key={key}
      tone="warning"
      title={treasuryCopy.settings.warnings[key].title}
      action={
        key === "notMember" &&
        onAddMe && (
          <Button variant="secondary" icon="plus" onClick={onAddMe} className="md:w-auto md:self-start">
            {treasuryCopy.settings.warnings.notMember.add}
          </Button>
        )
      }
    >
      {treasuryCopy.settings.warnings[key].body}
    </Notice>
  ));
}

import { Notice } from "@/components";
import { treasuryCopy } from "@/lib/treasury/copy";
import type { SettingsWarning } from "@/lib/treasury/settings";

/** What the group must know before it signs these settings. */
export function SettingsWarnings({ warnings }: { warnings: SettingsWarning[] }) {
  return warnings.map((key) => (
    <Notice key={key} tone="warning" title={treasuryCopy.settings.warnings[key].title}>
      {treasuryCopy.settings.warnings[key].body}
    </Notice>
  ));
}

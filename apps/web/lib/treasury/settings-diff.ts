import type { ConfigChange } from "@lihim/treasury";
import { describeSettings } from "./describe";

export interface SettingsDiff {
  settings: { key: string; label: string; old: string; value: string }[];
  members: { member: string; change: "added" | "removed" }[];
}

/** Only what a settings proposal changes. The order of the members is not a change: no rule depends on it. */
export function settingsDiff(now: ConfigChange, next: ConfigChange, tokenCode: string): SettingsDiff {
  const today = describeSettings(now.config, now.members.length, tokenCode);
  return {
    settings: describeSettings(next.config, next.members.length, tokenCode)
      .map((row, i) => ({ ...row, old: today[i]!.value }))
      .filter((row) => row.value !== row.old),
    members: [
      ...next.members.filter((m) => !now.members.includes(m)).map((member) => ({ member, change: "added" as const })),
      ...now.members.filter((m) => !next.members.includes(m)).map((member) => ({ member, change: "removed" as const })),
    ],
  };
}

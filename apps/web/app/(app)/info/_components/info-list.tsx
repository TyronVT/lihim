import { Icon, ListRow } from "@/components";
import { copy } from "@/lib/copy";
import { INFO_LIMITS, INFO_PRIVACY } from "@/lib/routes";
import { treasuryCopy } from "@/lib/treasury/copy";

const PAGES = [
  { href: INFO_PRIVACY, icon: "anonymous", title: copy.privacy.title, meta: copy.info.privacy },
  { href: INFO_LIMITS, icon: "treasury", title: treasuryCopy.limits.title, meta: treasuryCopy.limits.description },
] as const;

/** Every page that explains and does nothing. A new one goes here, and not in a bar. */
export function InfoList() {
  return (
    <ul className="flex flex-col gap-card-gap">
      {PAGES.map(({ href, icon, title, meta }) => (
        <li key={href}>
          <ListRow href={href} title={title} meta={meta} leading={<Icon icon={icon} className="shrink-0 text-text-2" />} />
        </li>
      ))}
    </ul>
  );
}

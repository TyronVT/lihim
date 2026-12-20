import { AnonymityBanner, Icon } from "@/components";
import { Link } from "@/components/link";
import { copy } from "@/lib/copy";
import { INFO_PRIVACY } from "@/lib/routes";

/** The anonymity line of a screen that collects answers. The whole banner opens "Who can see what". */
export function PrivacyBanner({ children }: { children: string }) {
  return (
    <Link href={INFO_PRIVACY} className="block rounded-md pressable-row hover:opacity-90">
      <AnonymityBanner className="[&>p]:flex-1">
        <span className="flex items-center gap-3">
          <span className="min-w-0 flex-1">
            {children}
            <span className="sr-only"> {copy.shell.privacy}</span>
          </span>
          <Icon icon="chevronRight" className="shrink-0 text-text-3" />
        </span>
      </AnonymityBanner>
    </Link>
  );
}

import { FooterLinks, Lockup, Screen } from "@/components";
import { copy } from "@/lib/copy";
import { DesktopHome } from "./_home/desktop-home";
import { GroupList } from "./_home/group-list";

/**
 * Home (UC05). Compact/medium: the group list, with "Create group" at its end, then the footer rows
 * (R12, R14). ≥ lg: DesktopHome opens the last group (the sidebar has the list), or shows the
 * empty state.
 */
export default function HomePage() {
  return (
    <Screen className="pt-3">
      <div className="flex flex-col gap-section lg:hidden">
        <Lockup markSize={32} className="min-h-11" />
        <div className="flex flex-col gap-4">
          <h1 className="text-title text-text-1">{copy.home.title}</h1>
          <GroupList />
        </div>
        <FooterLinks settings />
      </div>
      <DesktopHome />
    </Screen>
  );
}

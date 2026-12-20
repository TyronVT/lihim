"use client";

import { useRouter } from "next/navigation";
import { AppBar, ShellHeader } from "@/components";
import { copy } from "@/lib/copy";
import { APP_HOME, LANDING } from "@/lib/routes";
import { useSession } from "@/lib/session";

/** Not in the TypeScript DOM types of every version we build with. */
const canGoBack = () => (window as { navigation?: { canGoBack: boolean } }).navigation?.canGoBack ?? false;

/** Many screens link here, so Back goes to the page before. Without one, it goes home. */
function useBack() {
  const router = useRouter();
  const href = useSession().status === "signed-in" ? APP_HOME : LANDING;
  return { href, onBack: () => (canGoBack() ? router.back() : router.push(href)) };
}

export function PrivacyBar() {
  const { href, onBack } = useBack();
  return <AppBar title={copy.privacy.title} backHref={href} onBack={onBack} />;
}

/** The same at ≥ lg. */
export function PrivacyHeader() {
  return <ShellHeader back={useBack()} title={copy.privacy.title} context={copy.privacy.intro} />;
}

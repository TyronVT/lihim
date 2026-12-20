import type { Metadata } from "next";
import { copy } from "@/lib/copy";
import { InfoList } from "./_components/info-list";
import { InfoPage } from "./_components/info-page";

export const metadata: Metadata = { title: copy.info.title };

/** What the "i" in the bars opens. */
export default function InformationPage() {
  return (
    <InfoPage top title={copy.info.title}>
      <InfoList />
    </InfoPage>
  );
}

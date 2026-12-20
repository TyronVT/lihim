import type { Metadata } from "next";
import { Section } from "@/components";
import { treasuryCopy } from "@/lib/treasury/copy";
import { InfoPage } from "../_components/info-page";

const { limits } = treasuryCopy;

export const metadata: Metadata = { title: limits.title };

export default function TreasuryLimitsPage() {
  return (
    <InfoPage title={limits.title} intro={limits.description}>
      {limits.sections.map((section) => (
        <Section key={section.title} title={section.title}>
          <ul className="flex list-disc flex-col gap-2 pl-5 text-body text-text-2">
            {section.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Section>
      ))}
    </InfoPage>
  );
}

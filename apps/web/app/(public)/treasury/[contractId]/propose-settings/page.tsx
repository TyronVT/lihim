import type { Metadata } from "next";
import { treasuryCopy } from "@/lib/treasury/copy";
import { ProposeSettings } from "./_components/propose-settings";

export const metadata: Metadata = { title: treasuryCopy.proposeSettings.title };

export default function ProposeSettingsPage() {
  return <ProposeSettings />;
}

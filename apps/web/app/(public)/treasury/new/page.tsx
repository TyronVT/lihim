import type { Metadata } from "next";
import { treasuryCopy } from "@/lib/treasury/copy";
import { CreateTreasury } from "./_components/create-treasury";

export const metadata: Metadata = { title: treasuryCopy.create.title };

export default function NewTreasuryPage() {
  return <CreateTreasury />;
}

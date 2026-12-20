import type { Metadata } from "next";
import { treasuryCopy } from "@/lib/treasury/copy";
import { Deposit } from "./_components/deposit";

export const metadata: Metadata = { title: treasuryCopy.deposit.title };

export default function DepositPage() {
  return <Deposit />;
}

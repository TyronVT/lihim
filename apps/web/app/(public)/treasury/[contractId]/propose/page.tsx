import type { Metadata } from "next";
import { treasuryCopy } from "@/lib/treasury/copy";
import { ProposePayment } from "./_components/propose-payment";

export const metadata: Metadata = { title: treasuryCopy.payment.title };

export default function ProposePaymentPage() {
  return <ProposePayment />;
}

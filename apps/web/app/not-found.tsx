import type { Metadata } from "next";
import { ProblemPage } from "./_components/problem-page";
import { copy } from "@/lib/copy";

export const metadata: Metadata = { title: copy.errors.notFoundTitle };

export default function NotFound() {
  return <ProblemPage title={copy.errors.notFound} body={copy.errors.notFoundBody} />;
}

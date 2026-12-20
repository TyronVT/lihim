"use client";

import { useEffect } from "react";
import { Button } from "@/components";
import { copy } from "@/lib/copy";
import { ProblemPage } from "./_components/problem-page";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <ProblemPage
      title={copy.errors.generic}
      action={
        <Button variant="secondary" icon="retry" onClick={retry}>
          {copy.common.retry}
        </Button>
      }
    />
  );
}

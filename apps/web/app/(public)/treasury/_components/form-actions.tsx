"use client";

import type { ReactNode } from "react";
import { PinnedFooter } from "@/components";
import { MEDIA, useMediaQuery } from "@/lib/media";

/**
 * What finishes a form: pinned at the bottom below lg (give TreasuryScreen `withFooter`), in its
 * place from lg. `notice` goes above the pinned button and below the other, so the button never
 * moves when it appears.
 */
export function FormActions({ notice, children }: { notice?: ReactNode; children: ReactNode }) {
  const desktop = useMediaQuery(MEDIA.lg);
  if (!desktop) {
    return (
      <PinnedFooter>
        {notice}
        {children}
      </PinnedFooter>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {children}
      {notice}
    </div>
  );
}

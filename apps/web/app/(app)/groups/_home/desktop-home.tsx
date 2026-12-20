"use client";

import { useEffect } from "react";
import { Button, Notice, SkeletonList } from "@/components";
import { useNavigate } from "@/components/link";
import { copy } from "@/lib/copy";
import { repo } from "@/lib/data";
import { useQuery } from "@/lib/data/hooks";
import { lastGroupId } from "@/lib/last-group";
import { MEDIA, useMediaQuery } from "@/lib/media";
import { SKELETON_NOW } from "@/lib/skeleton-now";
import { NoGroups } from "./group-list";

/**
 * /groups at ≥ lg (lihim-UIUX-SPEC.md §3): the sidebar replaces Home's list, so open the
 * last-visited group (else the first one); with no groups, show the empty state here.
 * Renders nothing below lg, where Home stays the group list.
 */
export function DesktopHome() {
  const desktop = useMediaQuery(MEDIA.lg);
  const navigate = useNavigate();
  const groups = useQuery(() => (desktop ? repo.listMyGroups() : Promise.resolve(null)), [desktop]);
  const list = groups.status === "success" ? groups.data : null;

  useEffect(() => {
    if (!list || list.length === 0) return;
    const last = lastGroupId();
    const target = list.find((g) => g.id === last) ?? list[0]!;
    navigate(`/g/${encodeURIComponent(target.id)}`, { replace: true });
  }, [list, navigate]);

  if (!desktop) return null;
  return (
    <div className="hidden lg:flex lg:flex-col">
      <h1 className="sr-only">{copy.home.title}</h1>
      {groups.status === "error" ? (
        <Notice
          tone="danger"
          title={copy.errors.generic}
          action={
            <Button icon="retry" variant="secondary" onClick={groups.reload}>
              {copy.common.retry}
            </Button>
          }
        />
      ) : list && list.length === 0 ? (
        <NoGroups />
      ) : (
        <SkeletonList count={3} className={SKELETON_NOW} />
      )}
    </div>
  );
}

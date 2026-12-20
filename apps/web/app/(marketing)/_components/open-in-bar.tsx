"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components";
import { Link } from "@/components/link";
import { cn } from "@/lib/cn";
import { APP_HOME } from "@/lib/routes";
import { landingCopy as t } from "./copy";

/** "Open Lihim" in the bar. It shows only while the same button of the hero (`heroId`) is not on screen. */
export function OpenInBar({ heroId }: { heroId: string }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const hero = document.getElementById(heroId);
    if (!hero) return;
    const observer = new IntersectionObserver(([entry]) => setShown(!entry!.isIntersecting), { rootMargin: "-64px 0px 0px" });
    observer.observe(hero);
    return () => observer.disconnect();
  }, [heroId]);
  return (
    // The links beside it stand at the edge until the button needs the place.
    <div
      className={cn(
        "grid min-w-0 grid-cols-[1fr] transition-[grid-template-columns,opacity,visibility] duration-appear ease-appear",
        !shown && "invisible grid-cols-[0fr] opacity-0",
      )}
    >
      <div className={cn("min-w-0", !shown && "overflow-hidden")}>
        <Button asChild variant="secondary" block={false} icon="arrowRight" className="min-h-11 sm:ml-3 sm:whitespace-nowrap">
          <Link href={APP_HOME}>{t.open}</Link>
        </Button>
      </div>
    </div>
  );
}

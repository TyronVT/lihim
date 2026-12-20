import { cn } from "@/lib/cn";
import { Illustration } from "./illustration";

export interface WordmarkProps {
  /** Cap-height driver: font-size in px. Default 22. */
  size?: number;
  className?: string;
}

/** "Lihim" — Geist 600, −1.5% tracking, --text-1. No logotype tricks. */
export function Wordmark({ size = 22, className }: WordmarkProps) {
  return (
    <span
      className={cn("font-sans font-semibold text-text-1", className)}
      style={{ fontSize: size, lineHeight: 1, letterSpacing: "-0.015em" }}
    >
      Lihim
    </span>
  );
}

/** The flat mark of app/icon.svg without its dark tile, so it stands on both themes. */
export function Mark({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden className="shrink-0">
      <path
        fill="#64656A"
        d="M32 5C37 6 53.6 18 54.2 32C54.2 35.5 51 40 47.3 41.4C51 42.5 56.8 46 56.8 50.8C56.8 56 38 59.2 32 59.2C26 59.2 7.2 56 7.2 50.8C7.2 46 13 42.5 16.7 41.4C13 40 9.8 35.5 9.8 32C10.4 18 27 6 32 5Z"
      />
      <path fill="#0A0B0D" d="M15.5 32C17 26 24.5 22 32 22C39.5 22 47 26 48.5 32C44 38 35 47 32 54.5C29 47 20 38 15.5 32Z" />
      <path
        fill="#B5B4B8"
        d="M20.54 32.37C23.12 30.18 27.58 30.8 29.46 33.63C26.76 36.61 22.31 35.99 20.54 32.37ZM34.54 33.63C36.42 30.8 40.88 30.18 43.46 32.37C41.69 35.99 37.24 36.61 34.54 33.63Z"
      />
    </svg>
  );
}

export interface LockupProps {
  /** Mark height in px. ≥ 48 uses the full illustration; smaller uses the flat mark. Default 40. */
  markSize?: number;
  /** Show the tagline under the wordmark. */
  tagline?: string;
  className?: string;
}

/**
 * Mark + wordmark. Gap = 0.4 × mark height; wordmark cap height ≈ 40 % of
 * the mark (Geist cap height ≈ 0.7 em → font-size ≈ 0.57 × mark).
 */
export function Lockup({ markSize = 40, tagline, className }: LockupProps) {
  const fontSize = Math.round(markSize * 0.57);
  return (
    <div className={cn("flex items-center", className)} style={{ gap: Math.round(markSize * 0.4) }}>
      {markSize >= 48 ? (
        <Illustration name="mark" size={markSize} />
      ) : (
        <Mark size={markSize} />
      )}
      <div className="flex flex-col gap-1">
        <Wordmark size={fontSize} />
        {tagline && <span className="text-caption text-text-2">{tagline}</span>}
      </div>
    </div>
  );
}

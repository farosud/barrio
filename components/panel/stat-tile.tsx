import Link from "next/link";
import type { ReactNode } from "react";

type StatTileProps = {
  href: string;
  /** The big number. */
  value: ReactNode;
  label: string;
  /** One muted line under the label ("esperando tu OK"). */
  note?: ReactNode;
  /** Lights the note in the warm accent: something here needs a person. */
  attention?: boolean;
  className?: string;
  noteTestId?: string;
  testId?: string;
};

/** A panel stat tile (mockup 09): the number first, then what it counts, then one line of status. The whole tile is a link. */
export function StatTile({ href, value, label, note, attention = false, className = "", noteTestId, testId }: StatTileProps) {
  return (
    <Link
      href={href}
      data-testid={testId}
      className={`flex min-h-[116px] flex-col justify-between rounded-card border border-line bg-bg-card p-4 transition-colors hover:bg-bg-raised focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none active:scale-[0.99] motion-reduce:transition-none ${className}`}
    >
      <span className="text-[34px] leading-none font-bold tracking-tight text-text-primary">{value}</span>
      <span className="mt-3 block space-y-0.5">
        <span className="block text-[15px] leading-tight font-medium text-text-primary">{label}</span>
        {note ? (
          <span data-testid={noteTestId} className={`block text-meta leading-snug ${attention ? "text-accent-reason" : "text-text-muted"}`}>
            {note}
          </span>
        ) : null}
      </span>
    </Link>
  );
}

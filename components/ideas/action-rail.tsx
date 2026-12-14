"use client";
import type { ReactNode } from "react";

import Link from "next/link";

/** Lucide-style inline icons (lucide isn't in the repo). */
const svg = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export function StarIcon({ filled = false, className = "h-6 w-6" }: { filled?: boolean; className?: string }) {
  return (
    <svg {...svg} className={className} fill={filled ? "currentColor" : "none"}>
      <path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z" />
    </svg>
  );
}

export function ShuffleIcon({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg {...svg} className={className}>
      <path d="m18 14 4 4-4 4" />
      <path d="m18 2 4 4-4 4" />
      <path d="M2 18h1.973a4 4 0 0 0 3.3-1.7l5.454-8.6a4 4 0 0 1 3.3-1.7H22" />
      <path d="M2 6h1.972a4 4 0 0 1 3.6 2.2" />
      <path d="M22 18h-6.041a4 4 0 0 1-3.3-1.8l-.359-.45" />
    </svg>
  );
}

export function XIcon({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg {...svg} className={className}>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

export function PlusIcon({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg {...svg} className={className}>
      <path d="M5 12h14" />
      <path d="M12 5v14" />
    </svg>
  );
}

const CIRCLE = "inline-flex items-center justify-center rounded-full transition active:scale-95 focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none motion-reduce:transition-none";
const GLASS = "h-12 w-12 bg-black/35 text-white backdrop-blur-md hover:bg-black/50";
const LABEL = "mt-1 block max-w-[68px] text-center text-[11px] leading-[13px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]";

function Item({ children }: { children: ReactNode }) {
  return <div className="flex w-[68px] flex-col items-center">{children}</div>;
}

export type RailProps = {
  title: string;
  iria?: { on: boolean; count: number; disabled?: boolean; suggestOnly: boolean; onToggle: () => void };
  remixHref?: string;
  onDismiss?: () => void;
  /** Opens the "crear un plan" sheet owned by the screen. */
  onCreate?: () => void;
};

/**
 * The right-edge action rail (Emi, 14 Dec: "put them on the right … similar to
 * Instagram"). Top to bottom: iría, remixar (the one white circle), ✕, armar el mío.
 */
export function ActionRail({ title, iria, remixHref, onDismiss, onCreate }: RailProps) {
  const iriaLabel = iria?.suggestOnly ? "sugerir a organizadores" : "iría";
  return (
    <div role="group" aria-label={`acciones: ${title}`} data-testid="idea-rail" className="absolute right-1.5 bottom-4 z-10 flex flex-col items-center gap-3">
      {iria ? (
        <Item>
          <button
            type="button"
            aria-pressed={iria.on}
            aria-label={iria.suggestOnly ? `sugerir a organizadores: ${title}` : `iría: ${title}`}
            disabled={iria.disabled}
            onClick={iria.onToggle}
            className={`${CIRCLE} ${GLASS} ${iria.on ? "!text-accent-warm" : ""} disabled:opacity-50`}
          >
            <StarIcon filled={iria.on} className="h-[26px] w-[26px]" />
          </button>
          <span aria-hidden="true" className={LABEL}>
            {iria.count >= 2 ? iria.count : iria.on && !iria.suggestOnly ? "irías" : iriaLabel}
          </span>
        </Item>
      ) : null}
      {remixHref ? (
        <Item>
          <Link
            href={remixHref}
            aria-label={`remixar: ${title}`}
            className={`${CIRCLE} h-14 w-14 bg-white text-bg-base shadow-[0_4px_18px_rgba(0,0,0,0.35)] hover:bg-white/90`}
          >
            <ShuffleIcon className="h-7 w-7" />
          </Link>
          <span aria-hidden="true" className={`${LABEL} font-semibold`}>
            remixar
          </span>
        </Item>
      ) : null}
      {onDismiss ? (
        <Item>
          <button type="button" aria-label={`no me interesa: ${title}`} onClick={onDismiss} className={`${CIRCLE} ${GLASS}`}>
            <XIcon />
          </button>
          <span aria-hidden="true" className={LABEL}>
            no me interesa
          </span>
        </Item>
      ) : null}
      {onCreate ? (
        <Item>
          <button type="button" aria-haspopup="dialog" aria-label="crear un plan propio" onClick={onCreate} className={`${CIRCLE} ${GLASS}`}>
            <PlusIcon />
          </button>
          <span aria-hidden="true" className={LABEL}>
            armar el mío
          </span>
        </Item>
      ) : null}
    </div>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

export type SegmentedItem = { key: string; label: string; href: string };

/** The scrollLeft that puts `active` in the middle of `track`, kept inside what the track can scroll. */
export function scrollLeftToCenter(track: { clientWidth: number; scrollWidth: number }, active: { offsetLeft: number; offsetWidth: number }): number {
  const centered = active.offsetLeft + active.offsetWidth / 2 - track.clientWidth / 2;
  return Math.max(0, Math.min(centered, track.scrollWidth - track.clientWidth));
}

/**
 * A pill track of 2-8 sections where the current one is white (próximos/pasados, panel sections).
 * On a phone the panel's eight sections scroll sideways, so the current one is brought into view
 * on mount: otherwise "miembros" or "ajustes" opens with its own pill cut off at the edge.
 */
export function SegmentedControl({ items, active, label }: { items: SegmentedItem[]; active: string; label: string }) {
  const trackRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const track = trackRef.current;
    const current = track?.querySelector<HTMLElement>("[aria-current='page']");
    if (!track || !current) return;
    track.scrollLeft = scrollLeftToCenter(track, current);
  }, [active]);

  return (
    <nav ref={trackRef} aria-label={label} className="relative -mx-[22px] overflow-x-auto px-[22px] [scrollbar-width:none]">
      <div className="inline-flex min-w-full gap-1 rounded-full border border-line bg-bg-card p-1">
        {items.map((item) =>
          item.key === active ? (
            <span
              key={item.key}
              aria-current="page"
              className="inline-flex h-11 flex-1 items-center justify-center whitespace-nowrap rounded-full bg-white px-4 text-button-sm text-bg-base"
            >
              {item.label}
            </span>
          ) : (
            <Link
              key={item.key}
              href={item.href}
              className="inline-flex h-11 flex-1 items-center justify-center whitespace-nowrap rounded-full px-4 text-secondary text-text-secondary transition-colors hover:text-text-primary focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none"
            >
              {item.label}
            </Link>
          ),
        )}
      </div>
    </nav>
  );
}

"use client";

import { useState } from "react";
import type { EventType } from "@/lib/policy";
import type { VenuePhoto } from "@/lib/suggestions/types";

/** Fallback colours for ideas with no venue, by plan type. */
const TYPE_COLORS: Record<EventType, string> = {
  casual_meetup: "#5a4632",
  dinner: "#6b3a2e",
  workshop: "#2c3a48",
  home: "#4e3b2a",
  trip: "#36503a",
  paid: "#44333f",
  group_call: "#2f2a40",
  podcast_live: "#3b2e3a",
};

/**
 * The card's full-bleed backdrop (Instagram-style). A venue photo when the
 * source gives one (hotlinked, no referrer, never proxied); otherwise, or if
 * it fails to load, a gradient in the venue's colour with its initial. Never
 * a stock photo that could pass for the venue. A scrim at the top and a
 * stronger one at the bottom keep the header and caption legible.
 */
export function IdeaCover({ name, color, photo, type }: { name: string | null; color: string | null; photo: VenuePhoto | null; type: EventType }) {
  const [failed, setFailed] = useState(false);
  const base = color ?? TYPE_COLORS[type];
  const showPhoto = photo && !failed;
  return (
    <div aria-hidden={showPhoto ? undefined : true} className="absolute inset-0 overflow-hidden" style={{ backgroundColor: base }}>
      {showPhoto ? (
        // eslint-disable-next-line @next/next/no-img-element -- hotlinked from the source on purpose: no proxy, no optimizer cache
        <img
          src={photo.src}
          alt={name ? `foto de ${name}` : ""}
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div
          className="flex h-full w-full items-start justify-end p-6"
          style={{
            backgroundImage: `radial-gradient(120% 80% at 80% 10%, ${base} 0%, rgba(13,13,15,0.2) 70%), repeating-linear-gradient(135deg, rgba(255,255,255,0.035) 0 2px, transparent 2px 14px), linear-gradient(160deg, ${base}, #1a1416)`,
          }}
        >
          <span className="mt-24 text-[120px] leading-none font-semibold text-white/10 select-none">{(name ?? "·").charAt(0)}</span>
        </div>
      )}
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-32 bg-[linear-gradient(to_bottom,rgba(0,0,0,0.45),transparent)]" />
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-[62%] bg-[linear-gradient(to_bottom,transparent,rgba(13,13,15,0.72)_45%,rgba(13,13,15,0.96))]"
      />
      {showPhoto && photo.credit ? (
        <span className="absolute top-[max(18px,env(safe-area-inset-top))] right-3 rounded-full bg-black/35 px-2 py-0.5 text-[10px] text-white/70">
          foto: {photo.credit}
        </span>
      ) : null}
    </div>
  );
}

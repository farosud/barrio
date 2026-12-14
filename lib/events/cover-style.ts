import type { EventType } from "@/lib/policy";

/**
 * CSS gradient "covers" per event type (design plan: CSS gradient heroes,
 * no stock photos). Used by the feed hero, the feed row thumbnails and the
 * plan detail hero when an event has no uploaded cover.
 */
export const EVENT_COVER_GRADIENTS: Record<EventType, string> = {
  casual_meetup: "linear-gradient(135deg, #ff9a4d 0%, #c2410c 100%)",
  dinner: "linear-gradient(135deg, #f2765a 0%, #7c2d3a 100%)",
  workshop: "linear-gradient(135deg, #a78bfa 0%, #6d28d9 100%)",
  home: "linear-gradient(135deg, #fbbf24 0%, #b45309 100%)",
  trip: "linear-gradient(135deg, #34d399 0%, #047857 100%)",
  paid: "linear-gradient(135deg, #f472b6 0%, #9d174d 100%)",
  group_call: "linear-gradient(135deg, #38bdf8 0%, #1d4ed8 100%)",
  podcast_live: "linear-gradient(135deg, #2dd4bf 0%, #0f766e 100%)",
};

/** Soft "bokeh" light spots layered over a hero gradient, then darkened toward the bottom so white text stays readable. */
export function heroCoverBackground(type: EventType): string {
  return [
    "linear-gradient(180deg, rgba(0,0,0,0) 30%, rgba(10,10,12,0.85) 100%)",
    "radial-gradient(circle at 22% 28%, rgba(255,236,200,0.22) 0 6%, transparent 7%)",
    "radial-gradient(circle at 70% 18%, rgba(255,236,200,0.16) 0 4%, transparent 5%)",
    "radial-gradient(circle at 84% 48%, rgba(255,236,200,0.12) 0 9%, transparent 10%)",
    "radial-gradient(circle at 40% 60%, rgba(255,255,255,0.06) 0 14%, transparent 15%)",
    EVENT_COVER_GRADIENTS[type],
  ].join(", ");
}

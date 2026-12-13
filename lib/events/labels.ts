import type { EventType, LocationType } from "@/lib/policy";
export { REPORT_REASONS } from "@/lib/safety/report-reasons";

/** es-AR lowercase labels for the fixed P0a event types (lib/policy's EventType). */
export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  casual_meetup: "juntada",
  dinner: "cena",
  workshop: "taller",
  home: "en una casa",
  trip: "viaje o retiro",
  paid: "con pago",
  group_call: "llamada grupal",
  podcast_live: "podcast / en vivo",
};

export const LOCATION_TYPE_LABELS: Record<LocationType, string> = {
  in_person: "presencial",
  online: "online",
  hybrid: "híbrido",
};

export const EVENT_TYPES: EventType[] = [
  "casual_meetup",
  "dinner",
  "workshop",
  "home",
  "trip",
  "paid",
  "group_call",
  "podcast_live",
];

export const LOCATION_TYPES: LocationType[] = ["in_person", "online", "hybrid"];


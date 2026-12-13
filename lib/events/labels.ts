import type { EventType, LocationType } from "@/lib/policy";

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

/** Report reasons for the basic report entry point on an event (ticket 006 scope). */
export const REPORT_REASONS = [
  { value: "spam", label: "spam o publicidad" },
  { value: "inapropiado", label: "contenido inapropiado" },
  { value: "info_falsa", label: "la información es falsa o engañosa" },
  { value: "otro", label: "otro motivo" },
] as const;

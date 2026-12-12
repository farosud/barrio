import type { LocationType } from "./types";

export const MIN_MAX_PEOPLE = 1;
export const MAX_MAX_PEOPLE = 9999;

/** "Max people" (cupo máximo) must be a whole number between 1 and 9999 (ticket 006). */
export function isValidMaxPeople(value: number): boolean {
  return Number.isInteger(value) && value >= MIN_MAX_PEOPLE && value <= MAX_MAX_PEOPLE;
}

/** Online and híbrido events require a link; presencial does not use one (ticket 006). */
export function requiresOnlineUrl(locationType: LocationType): boolean {
  return locationType === "online" || locationType === "hybrid";
}

/** Any http(s) URL is accepted for the call/stream link (Meet, Zoom, X Spaces, YouTube, Discord...). */
export function isValidOnlineUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Whether an event's location fields are complete enough to save, per
 * location type: online/híbrido need a valid http(s) link, presencial does
 * not require one.
 */
export function isValidEventLocation(input: { locationType: LocationType; onlineUrl: string | null }): boolean {
  if (!requiresOnlineUrl(input.locationType)) return true;
  return input.onlineUrl !== null && isValidOnlineUrl(input.onlineUrl);
}

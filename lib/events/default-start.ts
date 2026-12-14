import { toZonedLocal } from "@/lib/time/zone";

/** Tomorrow at 20:00 in the community's zone, as a datetime-local value: a sensible evening slot instead of "this hour tomorrow" (1-2 AM at night). */
export function defaultStartAt(timeZone: string, now: Date = new Date()): string {
  return toZonedLocal(new Date(now.getTime() + 24 * 60 * 60 * 1000), timeZone).slice(0, 10) + "T20:00";
}

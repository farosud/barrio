// P0 gap (spec 3.10): quiet hours, default 23:00 to 08:00, except safety
// and urgent event changes. A notice held back here is not claimed, so it
// stays pending and the first job run after 08:00 sends it (pending notices
// stay eligible for a day; see store.listPending).
//
// Every community today uses America/Argentina/Mendoza, and the pending row
// doesn't carry a zone, so the default zone is used. Per-member quiet hours
// (a setting in perfil > avisos) are a follow-up.
import { DEFAULT_TIME_ZONE } from "@/lib/time/zone";

export const QUIET_START_HOUR = 23;
export const QUIET_END_HOUR = 8;

/** Event changes and cancellations go out at any hour: they may affect a plan happening soon. */
const URGENT_TYPES: ReadonlySet<string> = new Set(["event_changed", "event_cancelled"]);

function localHour(now: Date, timeZone: string): number {
  const hour = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone }).format(now);
  return Number(hour);
}

export function isQuietHour(now: Date, timeZone: string = DEFAULT_TIME_ZONE): boolean {
  const hour = localHour(now, timeZone);
  return hour >= QUIET_START_HOUR || hour < QUIET_END_HOUR;
}

/** True when this notice should wait until quiet hours end. */
export function shouldHoldForQuietHours(type: string, now: Date, timeZone: string = DEFAULT_TIME_ZONE): boolean {
  if (URGENT_TYPES.has(type) || type.startsWith("safety")) return false;
  return isQuietHour(now, timeZone);
}

import { roleLabel } from "./role-labels";
import { memberLabel } from "@/lib/profile/labels";
import { DEFAULT_TIME_ZONE } from "@/lib/time/zone";
import type { MemberRole } from "@/lib/policy";

// Community CSVs are read by organizers in a spreadsheet, so values are in
// Spanish and times are in the community's time zone, not raw database
// values ("member", "going", "2026-12-13T14:19:43.606867+00:00").

const RSVP_LABELS: Record<string, string> = {
  going: "voy",
  maybe: "quizás",
  waitlist: "en lista de espera",
  not_going: "no voy",
  cancelled: "canceló",
};

const ROLES: readonly string[] = ["member", "trusted_host", "organizer", "admin"];

/** "miembro", "host de confianza", "organizador", "admin"; empty stays empty (removed people have no role). */
export function exportRole(role: string | null | undefined): string {
  if (!role) return "";
  return ROLES.includes(role) ? roleLabel(role as MemberRole) : role;
}

export function exportRsvpStatus(status: string | null | undefined): string {
  if (!status) return "";
  return RSVP_LABELS[status] ?? status;
}

/** "14/12/2026 11:30" (day first, 24 hours) in the given zone; empty for no value, the raw text if it is not a date. */
export function exportDateTime(iso: string | null | undefined, timeZone: string = DEFAULT_TIME_ZONE): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const parts = new Intl.DateTimeFormat("es-AR", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return get("day") + "/" + get("month") + "/" + get("year") + " " + get("hour") + ":" + get("minute");
}

/** A person's name for a CSV row; people who never set one are "sin nombre todavía" rather than an empty cell. */
export function exportName(name: string | null | undefined): string {
  return memberLabel(name);
}

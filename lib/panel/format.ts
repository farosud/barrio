import { roleLabel } from "@/lib/communities/role-labels";
import type { MemberRole } from "@/lib/policy";
import type { HistoryEntry } from "./service";

/** "12 dic, 15:30" in the community's time zone, es-AR. */
export function formatPanelDateTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("es-AR", {
    timeZone,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));
}

export function formatPanelDate(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("es-AR", { timeZone, day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
}

const KIND_LABELS: Record<string, string> = {
  role_change: "cambio de rol",
  report_status: "reporte",
  member_suspend: "suspensión",
  member_unsuspend: "suspensión levantada",
  member_remove: "remoción",
  member_reinstate: "vuelta habilitada",
  settings_update: "ajustes",
};

export function historyKindLabel(kind: string): string {
  return KIND_LABELS[kind] ?? kind;
}

const DEFAULT_REASONS = new Set(["suspensión levantada", "vuelta habilitada"]);

function roleText(value: unknown): string {
  return value === "member" || value === "trusted_host" || value === "organizer" || value === "admin" ? roleLabel(value as MemberRole) : "otro rol";
}

/** One history entry as a sentence with names ("Ana cambió el rol de Luis: miembro → organizador"). */
export function historySentence(entry: HistoryEntry): string {
  const actor = entry.actorName ?? "alguien";
  const target = entry.targetName ?? "alguien sin nombre todavía";
  switch (entry.kind) {
    case "role_change": {
      const from = roleText(entry.details?.from);
      const to = roleText(entry.details?.to);
      if (entry.details?.automatic) return "automático: " + target + " pasó de " + from + " a " + to;
      return actor + " cambió el rol de " + target + ": " + from + " → " + to;
    }
    case "member_suspend":
      return actor + " suspendió a " + target;
    case "member_unsuspend":
      return actor + " levantó la suspensión de " + target;
    case "member_remove":
      return actor + " sacó a " + target + " de la comunidad";
    case "member_reinstate":
      return actor + " volvió a habilitar a " + target;
    case "report_status":
      return actor + (entry.details?.to === "resuelto" ? " resolvió" : " revisó") + " un reporte" + (entry.targetName ? " sobre " + entry.targetName : "");
    case "settings_update":
      return actor + " cambió los ajustes de la comunidad";
    default:
      return actor + " · " + historyKindLabel(entry.kind) + (entry.targetName ? " · " + entry.targetName : "");
  }
}

/** The reason under a history sentence, unless it is just the default text the buttons send. */
export function historyReason(entry: HistoryEntry): string | null {
  return entry.reason && !DEFAULT_REASONS.has(entry.reason) ? entry.reason : null;
}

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

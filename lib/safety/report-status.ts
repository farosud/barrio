// Ticket 016: report status labels, mirroring the CHECK constraint added in
// supabase/migrations/20261213110003_ticket016_report_categories_and_status.sql.
// Only ever set by set_report_status() (organizers/admins only) - "mis
// reportes" (app/profile/reports) just reads and labels it. No queue UI
// here - that is ticket 023's organizer panel.
export const REPORT_STATUS_LABELS: Record<string, string> = {
  recibido: "recibido",
  en_revision: "en revisión",
  resuelto: "resuelto",
};

export function reportStatusLabel(status: string): string {
  return REPORT_STATUS_LABELS[status] ?? status;
}

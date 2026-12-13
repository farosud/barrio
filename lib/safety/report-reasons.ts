// Ticket 016: one shared set of report categories for every report surface
// (event reports, and reporting a person from the host line, the attendee
// list or a member's profile) - mirrors the CHECK constraint added in
// supabase/migrations/20261213110003_ticket016_report_categories_and_status.sql.
// Previously lib/events/labels.ts had its own ad hoc set
// (spam/inapropiado/info_falsa/otro); this replaces it with exactly the
// five categories ticket 016 asks for.
export const REPORT_REASONS = [
  { value: "unsafe", label: "no me siento seguro/a" },
  { value: "harassment", label: "acoso" },
  { value: "misleading_plan", label: "el plan es engañoso" },
  { value: "spam", label: "spam o publicidad" },
  { value: "other", label: "otro motivo" },
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number]["value"];

export const REPORT_REASON_VALUES: ReportReason[] = REPORT_REASONS.map((r) => r.value);

export function isValidReportReason(value: string): value is ReportReason {
  return (REPORT_REASON_VALUES as string[]).includes(value);
}

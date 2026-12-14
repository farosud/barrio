// P0 gap (3.5 action matrix, "export data: Admin: Full community export").
// Admin-only CSV downloads for one community: members, attendance and
// feedback. Each kind fetches rows through a SECURITY DEFINER function
// that re-checks is_community_admin() itself (supabase/migrations/
// 20261214110001_p0gap_community_export.sql) - this module never reads
// the underlying tables directly, so there is no second place that has
// to remember the admin check.
import type { createClient } from "@/lib/supabase/server";
import { toCsv } from "./csv";
import { exportDateTime, exportName, exportRole, exportRsvpStatus } from "./export-format";
import { DEFAULT_TIME_ZONE } from "@/lib/time/zone";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export const EXPORT_KINDS = ["members", "attendance", "feedback"] as const;
export type ExportKind = (typeof EXPORT_KINDS)[number];

export function isExportKind(value: string): value is ExportKind {
  return (EXPORT_KINDS as readonly string[]).includes(value);
}

type Row = Record<string, unknown>;

async function rpcRows(supabase: SupabaseServerClient, fn: string, communityId: string): Promise<Row[]> {
  const { data, error } = await supabase.rpc(fn, { p_community_id: communityId });
  if (error) throw new Error(error.message);
  return (data ?? []) as Row[];
}

const STATUS_LABELS: Record<string, string> = {
  activo: "activo",
  suspendido: "suspendido",
  removido: "removido",
};

async function membersCsv(supabase: SupabaseServerClient, communityId: string, timeZone: string): Promise<string> {
  const rows = await rpcRows(supabase, "get_community_export_members", communityId);
  return toCsv(
    ["nombre", "email", "rol", "fecha de ingreso", "estado"],
    rows.map((row) => [
      exportName(row.display_name as string | null),
      row.email as string,
      exportRole(row.role as string | null),
      exportDateTime(row.joined_at as string | null, timeZone),
      STATUS_LABELS[row.status as string] ?? (row.status as string),
    ]),
  );
}

async function attendanceCsv(supabase: SupabaseServerClient, communityId: string, timeZone: string): Promise<string> {
  const rows = await rpcRows(supabase, "get_community_export_attendance", communityId);
  return toCsv(
    ["plan", "fecha", "miembro", "estado de rsvp", "hizo check-in"],
    rows.map((row) => [
      row.event_title as string,
      exportDateTime(row.start_at as string, timeZone),
      exportName(row.display_name as string | null),
      exportRsvpStatus(row.rsvp_status as string),
      row.checked_in ? "sí" : "no",
    ]),
  );
}

async function feedbackCsv(supabase: SupabaseServerClient, communityId: string, timeZone: string): Promise<string> {
  const rows = await rpcRows(supabase, "get_community_export_feedback", communityId);
  // Ticket 009: feedback is anonymous to the host, not a public rating -
  // get_community_export_feedback() never selects or joins the author's
  // identity (not even for an admin), so there is nothing here to leak.
  // The "autor" column stays a fixed label rather than being dropped,
  // since the ticket asks for it as one of the columns.
  return toCsv(
    ["plan", "fecha", "puntaje", "comentario", "autor"],
    rows.map((row) => [row.event_title as string, exportDateTime(row.start_at as string, timeZone), row.rating as number, (row.comment as string | null) ?? "", "anónimo"]),
  );
}

/** Builds the requested CSV. The caller must already have verified the signed-in person is an admin of `communityId`. */
export async function buildCommunityExportCsv(
  supabase: SupabaseServerClient,
  kind: ExportKind,
  communityId: string,
  timeZone: string = DEFAULT_TIME_ZONE,
): Promise<string> {
  if (kind === "members") return membersCsv(supabase, communityId, timeZone);
  if (kind === "attendance") return attendanceCsv(supabase, communityId, timeZone);
  return feedbackCsv(supabase, communityId, timeZone);
}

/** The file name carries today's date in the community's zone (not UTC, which is already tomorrow in the evening in Argentina). */
export function exportFileName(kind: ExportKind, communitySlug: string, now: Date, timeZone: string = DEFAULT_TIME_ZONE): string {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  return `barrio-${communitySlug}-${kind}-${day}.csv`;
}

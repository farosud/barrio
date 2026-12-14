// P0 gap (3.5 action matrix, "export data: Admin: Full community export").
// Admin-only CSV downloads for one community: members, attendance and
// feedback. Each kind fetches rows through a SECURITY DEFINER function
// that re-checks is_community_admin() itself (supabase/migrations/
// 20261214110001_p0gap_community_export.sql) - this module never reads
// the underlying tables directly, so there is no second place that has
// to remember the admin check.
import type { createClient } from "@/lib/supabase/server";
import { toCsv } from "./csv";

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

async function membersCsv(supabase: SupabaseServerClient, communityId: string): Promise<string> {
  const rows = await rpcRows(supabase, "get_community_export_members", communityId);
  return toCsv(
    ["nombre", "email", "rol", "fecha de ingreso", "estado"],
    rows.map((row) => [
      (row.display_name as string | null) ?? "",
      row.email as string,
      (row.role as string | null) ?? "",
      (row.joined_at as string | null) ?? "",
      STATUS_LABELS[row.status as string] ?? (row.status as string),
    ]),
  );
}

async function attendanceCsv(supabase: SupabaseServerClient, communityId: string): Promise<string> {
  const rows = await rpcRows(supabase, "get_community_export_attendance", communityId);
  return toCsv(
    ["plan", "fecha", "miembro", "estado de rsvp", "hizo check-in"],
    rows.map((row) => [
      row.event_title as string,
      row.start_at as string,
      (row.display_name as string | null) ?? "",
      row.rsvp_status as string,
      row.checked_in ? "sí" : "no",
    ]),
  );
}

async function feedbackCsv(supabase: SupabaseServerClient, communityId: string): Promise<string> {
  const rows = await rpcRows(supabase, "get_community_export_feedback", communityId);
  // Ticket 009: feedback is anonymous to the host, not a public rating -
  // get_community_export_feedback() never selects or joins the author's
  // identity (not even for an admin), so there is nothing here to leak.
  // The "autor" column stays a fixed label rather than being dropped,
  // since the ticket asks for it as one of the columns.
  return toCsv(
    ["plan", "fecha", "puntaje", "comentario", "autor"],
    rows.map((row) => [row.event_title as string, row.start_at as string, row.rating as number, (row.comment as string | null) ?? "", "anónimo"]),
  );
}

/** Builds the requested CSV. The caller must already have verified the signed-in person is an admin of `communityId`. */
export async function buildCommunityExportCsv(supabase: SupabaseServerClient, kind: ExportKind, communityId: string): Promise<string> {
  if (kind === "members") return membersCsv(supabase, communityId);
  if (kind === "attendance") return attendanceCsv(supabase, communityId);
  return feedbackCsv(supabase, communityId);
}

export function exportFileName(kind: ExportKind, communitySlug: string, now: Date): string {
  return `barrio-${communitySlug}-${kind}-${now.toISOString().slice(0, 10)}.csv`;
}

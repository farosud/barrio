// P0 gap (spec 3.5 action matrix, "export data: own data"; 3.22 access
// requests under Law 25.326). Everything here is a plain RLS read with the
// member's own session, filtered to their own rows.
//
// Deliberately left out: the reliability inputs (spec 3.9: "never appears
// in any member-facing surface"), token hashes and the calendar feed token
// (secrets), and other people's rows.
import type { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/** [table, columns, column that must equal the member's id] */
export const EXPORT_SOURCES = [
  ["users", "id, created_at, email_verified_at, is_adult_confirmed, conduct_accepted_at, conduct_version", "id"],
  ["profiles", "*", "user_id"],
  ["profile_private", "*", "user_id"],
  ["preferences", "*", "user_id"],
  ["memberships", "community_id, role, created_at, conduct_accepted_at", "user_id"],
  ["rsvps", "event_id, status, created_at, updated_at", "user_id"],
  ["events", "id, community_id, type, title, description, start_at, end_at, status, created_at", "host_id"],
  ["feedback", "*", "user_id"],
  ["reports", "id, target_type, reason, created_at", "reporter_id"],
  ["blocks", "blocked_id, created_at", "blocker_id"],
  ["notification_preferences", "*", "user_id"],
  ["agent_tokens", "name, token_prefix, created_at, expires_at, revoked_at, last_used_at", "user_id"],
  ["suggestion_interest", "suggestion_id, created_at", "user_id"],
  ["suggestion_events", "suggestion_id, kind, reason, created_at", "user_id"],
  ["member_interests", "source, label, kind, weight, hidden, created_at, updated_at", "user_id"],
  ["member_interest_sources", "source, handle, status, last_synced_at, muted_labels", "user_id"],
] as const;

export type MyDataExport = {
  exportedAt: string;
  userId: string;
  data: Record<string, unknown[]>;
  notIncluded: string[];
};

export async function buildMyDataExport(supabase: SupabaseServerClient, userId: string, now = new Date()): Promise<MyDataExport> {
  const results = await Promise.all(
    EXPORT_SOURCES.map(async ([table, columns, ownerColumn]) => {
      const { data, error } = await supabase.from(table).select(columns).eq(ownerColumn, userId);
      return [table, error ? [] : ((data ?? []) as unknown[])] as const;
    }),
  );
  return {
    exportedAt: now.toISOString(),
    userId,
    data: Object.fromEntries(results),
    notIncluded: [
      "tu puntaje de confiabilidad (es privado y no se muestra en ningún lado)",
      "tokens y links secretos (solo guardamos un hash)",
      "datos de otras personas",
    ],
  };
}

export function exportFileName(now: Date): string {
  return "barrio-mis-datos-" + now.toISOString().slice(0, 10) + ".json";
}

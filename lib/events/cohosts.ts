import type { createClient } from "@/lib/supabase/server";
import { memberLabel } from "@/lib/profile/labels";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export const MAX_COHOSTS = 5;

export type Cohost = { userId: string; label: string };

/** Current co-hosts with their names (plain RLS reads: event_cohosts and profiles are readable within the community). */
export async function listCohosts(supabase: SupabaseServerClient, eventId: string): Promise<Cohost[]> {
  const { data, error } = await supabase.from("event_cohosts").select("user_id").eq("event_id", eventId).order("created_at");
  if (error) throw new Error(error.message);
  const ids = ((data ?? []) as { user_id: string }[]).map((row) => row.user_id);
  if (ids.length === 0) return [];
  const { data: profiles } = await supabase.from("profiles").select("user_id, display_name").in("user_id", ids);
  const names = new Map(((profiles ?? []) as { user_id: string; display_name: string | null }[]).map((p) => [p.user_id, p.display_name]));
  return ids.map((id) => ({ userId: id, label: memberLabel(names.get(id)) }));
}

/** Members who could become co-hosts (search_cohost_candidates: managers only, skips blocks, host and current co-hosts). */
export async function searchCohostCandidates(supabase: SupabaseServerClient, eventId: string, query: string): Promise<Cohost[]> {
  if (query.trim().length < 2) return [];
  const { data, error } = await supabase.rpc("search_cohost_candidates", { p_event_id: eventId, p_query: query });
  if (error) throw new Error(error.message);
  return ((data ?? []) as { user_id: string; display_name: string | null }[]).map((row) => ({
    userId: row.user_id,
    label: memberLabel(row.display_name),
  }));
}

export async function addCohost(supabase: SupabaseServerClient, eventId: string, userId: string): Promise<void> {
  const { error } = await supabase.rpc("add_event_cohost", { p_event_id: eventId, p_user_id: userId });
  if (error) throw new Error(error.message);
}

export async function removeCohost(supabase: SupabaseServerClient, eventId: string, userId: string): Promise<void> {
  const { error } = await supabase.rpc("remove_event_cohost", { p_event_id: eventId, p_user_id: userId });
  if (error) throw new Error(error.message);
}

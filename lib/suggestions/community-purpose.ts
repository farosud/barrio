// Reads and writes a community's purpose text ("de qué va la comunidad").
// The read is its own query, and fails soft, so a database that doesn't have
// the column yet (the migration is applied to hosted projects by hand) only
// loses the focus: every page keeps working with the general deck.
import type { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/** Members read their own community's row under RLS. Null when unset or unreadable. */
export async function getCommunityPurpose(supabase: SupabaseServerClient, communityId: string): Promise<string | null> {
  const { data, error } = await supabase.from("communities").select("purpose").eq("id", communityId).maybeSingle();
  if (error || !data) return null;
  const purpose = (data as { purpose?: unknown }).purpose;
  return typeof purpose === "string" && purpose.trim() ? purpose : null;
}

/** Admins only (checked in SQL). An empty text clears it. */
export async function setCommunityPurpose(supabase: SupabaseServerClient, communityId: string, purpose: string): Promise<void> {
  const { error } = await supabase.rpc("set_community_purpose", { p_community_id: communityId, p_purpose: purpose });
  if (error) throw new Error(error.message);
}

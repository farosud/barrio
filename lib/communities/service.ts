import type { createClient } from "@/lib/supabase/server";
import type { MemberRole } from "@/lib/policy";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type MemberCommunity = {
  id: string;
  slug: string;
  name: string;
  role: MemberRole;
};

export type Community = {
  id: string;
  slug: string;
  name: string;
  timeZone: string;
  locale: string;
  suspendedAt: string | null;
};

/**
 * Every community the signed-in caller belongs to, for the community
 * switcher (ticket 005, mockup 08). RLS already scopes memberships and
 * communities to the caller's own rows. One request: each membership with
 * its community embedded (it used to be two requests one after the other).
 * A membership whose community RLS hides is skipped.
 */
// Organizers and admins can read every membership in their community (panel). Callers that read the role pass
// their user id, so another member's row can't be taken for theirs.
export async function getMemberCommunities(supabase: SupabaseServerClient, userId?: string): Promise<MemberCommunity[]> {
  let query = supabase.from("memberships").select("role, communities(id, slug, name)");
  if (userId) query = query.eq("user_id", userId);
  const { data, error } = await query.order("created_at", { ascending: true });
  if (error) throw new Error(error.message);

  type CommunityEmbed = { id: string; slug: string; name: string };
  type Row = { role: string; communities: CommunityEmbed | CommunityEmbed[] | null };
  const seen = new Set<string>();
  const result: MemberCommunity[] = [];
  for (const row of (data ?? []) as Row[]) {
    const community = Array.isArray(row.communities) ? row.communities[0] : row.communities;
    if (!community || seen.has(community.id)) continue;
    seen.add(community.id);
    result.push({ id: community.id, slug: community.slug, name: community.name, role: row.role as MemberRole });
  }
  return result;
}

/** A community by slug, or null if it doesn't exist or the caller isn't a member (RLS). */
export async function getCommunityBySlug(supabase: SupabaseServerClient, slug: string): Promise<Community | null> {
  const { data, error } = await supabase
    .from("communities")
    .select("id, slug, name, time_zone, locale, suspended_at")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;

  return {
    id: data.id,
    slug: data.slug,
    name: data.name,
    timeZone: data.time_zone,
    locale: data.locale,
    suspendedAt: data.suspended_at,
  };
}

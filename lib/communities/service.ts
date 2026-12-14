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
 * switcher (ticket 005, mockup 08). RLS already scopes `memberships` and
 * `communities` to the caller's own rows. Two plain selects (rather than
 * one embedded `communities(...)` select) to keep the result shape simple
 * and avoid guessing the join cardinality without generated DB types.
 */
export async function getMemberCommunities(supabase: SupabaseServerClient, userId?: string): Promise<MemberCommunity[]> {
  // Organizers and admins can read every membership in their community
  // (panel). Callers that read the role pass their user id, so another
  // member's row can't overwrite theirs in the map below.
  let membershipsQuery = supabase.from("memberships").select("community_id, role");
  if (userId) membershipsQuery = membershipsQuery.eq("user_id", userId);
  const { data: memberships, error: membershipsError } = await membershipsQuery.order("created_at", { ascending: true });
  if (membershipsError) throw new Error(membershipsError.message);
  if (!memberships || memberships.length === 0) return [];

  const roleByCommunityId = new Map(memberships.map((m) => [m.community_id as string, m.role as MemberRole]));

  const { data: communities, error: communitiesError } = await supabase
    .from("communities")
    .select("id, slug, name")
    .in("id", [...roleByCommunityId.keys()]);
  if (communitiesError) throw new Error(communitiesError.message);

  const communityById = new Map((communities ?? []).map((c) => [c.id as string, c]));

  return [...roleByCommunityId.keys()]
    .map((communityId) => communityById.get(communityId))
    .filter((community): community is NonNullable<typeof community> => community !== undefined)
    .map((community) => ({
      id: community.id,
      slug: community.slug,
      name: community.name,
      role: roleByCommunityId.get(community.id) as MemberRole,
    }));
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

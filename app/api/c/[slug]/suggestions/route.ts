import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/supabase/session-user";
import type { MemberRole } from "@/lib/policy";
import { parseSuggestionQuery } from "@/lib/suggestions/api";
import { selectVenueSource } from "@/lib/suggestions/adapters";
import { getCommunityPurpose } from "@/lib/suggestions/community-purpose";
import { SUGGESTIONS_DEFAULT_CITY } from "@/lib/suggestions/config";
import { createSupabaseSuggestionStore, getSuggestionPage } from "@/lib/suggestions/service";

type RouteParams = { params: Promise<{ slug: string }> };

type MembershipRow = {
  role: string;
  communities: { id: string; name: string; suspended_at: string | null } | { id: string; name: string; suspended_at: string | null }[] | null;
};

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

/**
 * Proponer "ideas para vos" scroll (spec section 5): one page of the deck.
 * GET /api/c/[slug]/suggestions?cursor=0&limit=10&exclude=<id,id>
 * Signed-in members of this community only. Every read uses the member's own
 * session (RLS); deal_suggestions() re-checks membership in SQL. Pages are
 * per member, so nothing is cached.
 */
export async function GET(request: Request, { params }: RouteParams): Promise<Response> {
  const { slug } = await params;
  const query = parseSuggestionQuery(new URL(request.url).searchParams);
  if (!query) return json({ error: "parámetros inválidos" }, 400);

  const supabase = await createClient();
  const user = await getSessionUser(supabase);
  if (!user) return json({ error: "iniciá sesión" }, 401);

  const [{ data: userRow }, { data: membershipRow }] = await Promise.all([
    supabase.from("users").select("platform_suspended_at").eq("id", user.id).single(),
    supabase
      .from("memberships")
      .select("role, communities!inner(id, name, suspended_at)")
      .eq("user_id", user.id)
      .eq("communities.slug", slug)
      .maybeSingle(),
  ]);
  if (userRow?.platform_suspended_at) return json({ error: "cuenta suspendida" }, 403);

  const membership = membershipRow as MembershipRow | null;
  const community = Array.isArray(membership?.communities) ? membership.communities[0] : membership?.communities;
  if (!membership || !community || community.suspended_at) return json({ error: "no encontramos esa comunidad" }, 404);

  try {
    const communityPurpose = await getCommunityPurpose(supabase, community.id);
    const page = await getSuggestionPage(
      createSupabaseSuggestionStore(supabase),
      selectVenueSource(supabase),
      {
        userId: user.id,
        communityId: community.id,
        communityName: community.name,
        role: membership.role as MemberRole,
        city: SUGGESTIONS_DEFAULT_CITY,
        communityPurpose,
      },
      query,
      new Date(),
    );
    return json(page);
  } catch {
    return json({ error: "no pudimos traer más ideas" }, 500);
  }
}

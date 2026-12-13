import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCommunityBySlug } from "@/lib/communities/service";
import type { MemberRole } from "@/lib/policy";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type CommunityMemberContext = {
  supabase: SupabaseServerClient;
  userId: string;
  emailVerified: boolean;
  communityId: string;
  communitySlug: string;
  communityName: string;
  communityTimeZone: string;
  role: MemberRole;
};

/**
 * Every propose/approve/event-detail page and Server Action needs this: a
 * signed-in member of the community named by `slug`, with their role and
 * verification status. Unlike lib/onboarding's requireVerifiedMember, an
 * unverified member is let through (callers that need verification, like
 * proposing, check `emailVerified` themselves) so a browsing-only
 * unverified member can still see an event detail page, just not act on it.
 */
export async function requireCommunityMember(slug: string): Promise<CommunityMemberContext> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    redirect("/welcome");
  }

  const community = await getCommunityBySlug(supabase, slug);
  if (!community) {
    // Not a member (RLS hides the community) or no such community: the join
    // landing (ticket 019) shows a public/request community, and sends
    // anything else on to /onboarding.
    redirect(`/c/${slug}/unirme`);
  }

  const { data: membershipRow } = await supabase
    .from("memberships")
    .select("role")
    .eq("community_id", community.id)
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (!membershipRow) {
    redirect(`/c/${slug}/unirme`);
  }

  const { data: userRow } = await supabase
    .from("users")
    .select("email_verified_at")
    .eq("id", data.user.id)
    .single();

  return {
    supabase,
    userId: data.user.id,
    emailVerified: Boolean(userRow?.email_verified_at),
    communityId: community.id,
    communitySlug: community.slug,
    communityName: community.name,
    communityTimeZone: community.timeZone,
    role: membershipRow.role as MemberRole,
  };
}

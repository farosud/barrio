import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCommunityBySlug } from "@/lib/communities/service";
import { getSessionUser } from "@/lib/supabase/session-user";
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

type MembershipWithCommunity = {
  role: string;
  communities:
    | { id: string; slug: string; name: string; time_zone: string; locale: string; suspended_at: string | null }
    | { id: string; slug: string; name: string; time_zone: string; locale: string; suspended_at: string | null }[]
    | null;
};

/**
 * Every propose/approve/event-detail page and Server Action needs this: a
 * signed-in member of the community named by `slug`, with their role and
 * verification status. Unlike lib/onboarding's requireVerifiedMember, an
 * unverified member is let through (callers that need verification, like
 * proposing, check `emailVerified` themselves) so a browsing-only
 * unverified member can still see an event detail page, just not act on it.
 *
 * One round trip after the session check: the user's flags, and the
 * membership with its community embedded, are read together (this used to be
 * five requests one after another, about 700 ms of a page's load).
 */
export async function requireCommunityMember(slug: string): Promise<CommunityMemberContext> {
  const supabase = await createClient();
  const user = await getSessionUser(supabase);
  if (!user) {
    redirect("/welcome");
  }

  const [{ data: userRow }, { data: membershipRow }] = await Promise.all([
    supabase.from("users").select("platform_suspended_at, email_verified_at").eq("id", user.id).single(),
    supabase
      .from("memberships")
      .select("role, communities!inner(id, slug, name, time_zone, locale, suspended_at)")
      .eq("user_id", user.id)
      .eq("communities.slug", slug)
      .maybeSingle(),
  ]);

  // Ticket p0g-12: a platform-suspended caller is blocked from every
  // action immediately - see app/suspendido/page.tsx and the ticket file
  // for why this, not blocking sign-in itself, is the chosen mechanism.
  if (userRow?.platform_suspended_at) {
    redirect("/suspendido");
  }

  const membership = membershipRow as MembershipWithCommunity | null;
  const community = Array.isArray(membership?.communities) ? membership.communities[0] : membership?.communities;

  if (!membership || !community) {
    // Not a member: the join landing (ticket 019) shows a public/request
    // community, and sends anything else on to /onboarding. A suspended
    // community still explains itself to platform staff who are not members.
    const visible = await getCommunityBySlug(supabase, slug);
    if (visible?.suspendedAt) {
      redirect(`/c/${slug}/suspendida`);
    }
    redirect(`/c/${slug}/unirme`);
  }

  // Ticket p0g-12: a suspended community is hidden from everyone except
  // platform staff, but its own members (not just admins) still get a
  // clear explanation rather than a confusing dead end.
  if (community.suspended_at) {
    redirect(`/c/${slug}/suspendida`);
  }

  return {
    supabase,
    userId: user.id,
    emailVerified: Boolean(userRow?.email_verified_at),
    communityId: community.id,
    communitySlug: community.slug,
    communityName: community.name,
    communityTimeZone: community.time_zone,
    role: membership.role as MemberRole,
  };
}

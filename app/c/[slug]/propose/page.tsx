import { AuthShell } from "@/components/auth/auth-shell";
import { CommunitySwitcher } from "@/components/communities/community-switcher";
import { ProposeForm } from "@/components/events/propose-form";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { getMemberCommunities } from "@/lib/communities/service";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { getProfile, getProfilePrivate } from "@/lib/profile/service";
import { rankIdeas } from "@/lib/scout/ideas";

// Reads the member's session, community and role per request - never prerendered.
export const instant = false;

type ProposePageProps = {
  params: Promise<{ slug: string }>;
};

/**
 * Ticket 006: the propose screen. An unverified member (ticket 003) can
 * still browse but cannot propose - canRsvp/getEffectiveEventPermission
 * from lib/policy enforce this server-side for RSVP/propose writes, and
 * this page shows the same reminder rather than the form.
 */
export default async function ProposePage({ params }: ProposePageProps) {
  const { slug } = await params;
  const ctx = await requireCommunityMember(slug);
  const communities = await getMemberCommunities(ctx.supabase);

  if (!ctx.emailVerified) {
    return (
      <div className="flex flex-1 flex-col">
        <CommunitySwitcher communities={communities} currentSlug={slug} />
        <AuthShell title="confirmá tu email" subtitle={ctx.communityName}>
          <p className="text-text-primary">para proponer un plan en {ctx.communityName} necesitás confirmar tu email primero.</p>
        </AuthShell>
        <MemberTabBar active="proponer" communitySlug={slug} />
      </div>
    );
  }

  const [profile, profilePrivate] = await Promise.all([
    getProfile(ctx.supabase, ctx.userId),
    getProfilePrivate(ctx.supabase, ctx.userId),
  ]);

  const ideas = rankIdeas({
    interests: profile?.interests ?? [],
    city: profilePrivate?.city ?? null,
    modality: (profilePrivate?.preferences.modality as "online" | "presencial" | "híbrido" | null | undefined) ?? null,
  });

  return (
    <div className="flex flex-1 flex-col">
      <CommunitySwitcher communities={communities} currentSlug={slug} />
      <ProposeForm communitySlug={slug} communityId={ctx.communityId} communityName={ctx.communityName} role={ctx.role} timeZone={ctx.communityTimeZone} ideas={ideas} />
      <MemberTabBar active="proponer" communitySlug={slug} />
    </div>
  );
}

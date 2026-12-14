import { AuthShell } from "@/components/auth/auth-shell";
import { ProposeForm } from "@/components/events/propose-form";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { BackBar } from "@/components/ui/page-header";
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

  if (!ctx.emailVerified) {
    return (
      <div className="flex flex-1 flex-col">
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
    // A focused flow: no tab bar, the publish button is pinned to the bottom instead (spec: flows hide the tabs).
    <div className="flex flex-1 flex-col">
      <BackBar href={`/c/${slug}`} />
      <ProposeForm communitySlug={slug} communityId={ctx.communityId} communityName={ctx.communityName} role={ctx.role} timeZone={ctx.communityTimeZone} ideas={ideas} />
    </div>
  );
}

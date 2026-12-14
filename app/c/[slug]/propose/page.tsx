import { ProposeFormScreen } from "@/components/events/propose-form-screen";
import { IdeasScreen } from "@/components/ideas/ideas-screen";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { selectVenueSource } from "@/lib/suggestions/adapters";
import type { SuggestionPage } from "@/lib/suggestions/api";
import { getCommunityPurpose } from "@/lib/suggestions/community-purpose";
import { SUGGESTIONS_DEFAULT_CITY } from "@/lib/suggestions/config";
import { proponerScrollEnabled } from "@/lib/suggestions/flag";
import { createSupabaseSuggestionStore, getSuggestionPage } from "@/lib/suggestions/service";

// Reads the member's session, community and role per request - never prerendered.
export const instant = false;

type ProposePageProps = {
  params: Promise<{ slug: string }>;
};

/**
 * The proponer tab. With PROPONER_SCROLL_ENABLED (on unless set to false) it
 * is the "ideas para vos" scroll; the custom form lives at ./form. With the
 * flag off it is the form, as before.
 */
export default async function ProposePage({ params }: ProposePageProps) {
  const { slug } = await params;
  if (!proponerScrollEnabled()) return <ProposeFormScreen slug={slug} backHref={`/c/${slug}`} />;

  const ctx = await requireCommunityMember(slug);
  let initialPage: SuggestionPage | null = null;
  try {
    const communityPurpose = await getCommunityPurpose(ctx.supabase, ctx.communityId);
    initialPage = await getSuggestionPage(
      createSupabaseSuggestionStore(ctx.supabase),
      selectVenueSource(ctx.supabase),
      { userId: ctx.userId, communityId: ctx.communityId, communityName: ctx.communityName, role: ctx.role, city: SUGGESTIONS_DEFAULT_CITY, communityPurpose },
      { cursor: 0, limit: 10, exclude: [] },
      new Date(),
    );
  } catch {
    // The client retries through /api/c/[slug]/suggestions and shows the error card if that fails too.
  }

  return (
    <div className="flex flex-1 flex-col">
      <main className="flex-1">
        <IdeasScreen communitySlug={slug} communityName={ctx.communityName} initialPage={initialPage} />
      </main>
      <MemberTabBar active="proponer" communitySlug={slug} />
    </div>
  );
}

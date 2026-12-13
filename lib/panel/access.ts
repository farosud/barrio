import { redirect } from "next/navigation";
import { requireCommunityMember, type CommunityMemberContext } from "@/lib/events/require-community-member";
import { canOpenPanel } from "@/lib/policy";

/**
 * Every panel page and action starts here: a signed-in member who is an
 * organizer or admin of the community in the URL. Anyone else is sent back
 * to the community feed (a suspended organizer is not even a member as far
 * as RLS is concerned, so requireCommunityMember already turns them away).
 */
export async function requirePanelAccess(slug: string): Promise<CommunityMemberContext> {
  const ctx = await requireCommunityMember(slug);
  if (!canOpenPanel(ctx.role)) redirect(`/c/${slug}`);
  return ctx;
}

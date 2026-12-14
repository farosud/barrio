// P0G-13: the weekly digest's actual content (spec 3.10) - top picks per
// community, a count of the rest, one idea that needs a host, and a link
// to the week. Every read here runs through `supabase`'s own RLS, exactly
// like any other page: the caller passes either the member's real session
// client (the live preview, /profile/notifications) or a short-lived
// per-member client minted the same way the MCP server does it
// (lib/mcp/auth.ts, see lib/digest/job.ts) - never the service role, so a
// bug here can't show a member a plan they couldn't otherwise see.
//
// Nothing is re-scored or re-worded: picks and their reason lines come
// straight from lib/feed/service.ts's listWeeklyFeed (the exact function
// and ranking the member's own weekly feed uses), and the idea comes from
// lib/scout/ideas.ts's rankIdeas (the exact list the propose screen shows
// under "planes recomendados para vos") - the closest thing this codebase
// has to spec 3.10's "idea needing a host": a plan nobody has proposed yet,
// one tap away from becoming a real one. There is no "unclaimed plan"
// concept anywhere else to reuse instead.
import type { SupabaseClient } from "@supabase/supabase-js";
import { listWeeklyFeed } from "@/lib/feed/service";
import { getProfile, getProfilePrivate } from "@/lib/profile/service";
import { rankIdeas } from "@/lib/scout/ideas";
import { getIsoWeek } from "./iso-week";
import { resolveMemberTimeZone } from "./zone";

export const DIGEST_PICKS_PER_COMMUNITY = 3;

export type DigestPick = { eventId: string; title: string; startAt: string; reason: string };

export type DigestSection = {
  communityId: string;
  communitySlug: string;
  communityName: string;
  picks: DigestPick[];
  /** How many other published plans exist this week in this community, beyond the picks above. */
  moreCount: number;
};

export type DigestIdea = { title: string; line: string; reason: string; communitySlug: string };

export type DigestContent = {
  isoYear: number;
  isoWeek: number;
  timeZone: string;
  sections: DigestSection[];
  idea: DigestIdea | null;
  /** "ver la semana" - the primary (oldest-joined) community's feed. */
  weekHref: string;
};

type MemberCommunityZone = { id: string; slug: string; name: string; timeZone: string };

/**
 * Every community this member belongs to, oldest-joined first - that
 * ordering is also what picks the "primary" community (the idea's propose
 * link, and "ver la semana") when they belong to more than one, the same
 * tie-break lib/digest/job.ts uses to resolve which community's zone backs
 * the profile-zone fallback. Two plain selects, same shape as
 * lib/communities/service.ts's getMemberCommunities - explicit
 * `eq("user_id", userId)` rather than relying only on RLS's own (broader)
 * "read within own communities" policy.
 */
async function listMemberCommunitiesWithZone(supabase: SupabaseClient, userId: string): Promise<MemberCommunityZone[]> {
  const { data: memberships, error } = await supabase
    .from("memberships")
    .select("community_id, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  if (!memberships || memberships.length === 0) return [];

  const communityIds = memberships.map((row) => row.community_id as string);
  const { data: communities, error: communitiesError } = await supabase
    .from("communities")
    .select("id, slug, name, time_zone")
    .in("id", communityIds);
  if (communitiesError) throw new Error(communitiesError.message);

  const byId = new Map((communities ?? []).map((community) => [community.id as string, community]));
  return communityIds
    .map((id) => byId.get(id))
    .filter((community): community is NonNullable<typeof community> => community !== undefined)
    .map((community) => ({
      id: community.id as string,
      slug: community.slug as string,
      name: community.name as string,
      timeZone: community.time_zone as string,
    }));
}

/**
 * One member's whole digest, combined across every community they belong
 * to (spec 3.10, "member in 3 communities: one combined digest with
 * sections") - null only when they belong to no community at all.
 *
 * `resolvedTimeZone` lets a caller that already resolved this member's zone
 * (lib/digest/job.ts's due-check, which has to know it before it even gets
 * here) skip resolving it a second time; the live preview
 * (/profile/notifications) has no reason to have done that yet, so it
 * leaves this out and the primary community's zone plus the member's own
 * profile override (lib/digest/zone.ts's resolveMemberTimeZone - the one
 * precedence used everywhere in this ticket) are resolved here instead.
 * Either way it is the same helper, never a second rule.
 */
export async function buildDigestContent(
  supabase: SupabaseClient,
  userId: string,
  now: Date = new Date(),
  resolvedTimeZone?: string,
): Promise<DigestContent | null> {
  const communities = await listMemberCommunitiesWithZone(supabase, userId);
  if (communities.length === 0) return null;
  const primary = communities[0];

  const [profile, profilePrivate] = await Promise.all([
    getProfile(supabase as Parameters<typeof getProfile>[0], userId),
    getProfilePrivate(supabase as Parameters<typeof getProfilePrivate>[0], userId),
  ]);

  const timeZone = resolvedTimeZone ?? resolveMemberTimeZone(primary.timeZone, profilePrivate?.time_zone ?? null);
  const { isoYear, isoWeek } = getIsoWeek(now, timeZone);

  const sections: DigestSection[] = [];
  for (const community of communities) {
    const scored = await listWeeklyFeed(supabase as Parameters<typeof listWeeklyFeed>[0], community.id, userId, community.timeZone);
    if (scored.length === 0) continue;
    const picks = scored.slice(0, DIGEST_PICKS_PER_COMMUNITY).map((event) => ({
      eventId: event.id,
      title: event.title,
      startAt: event.startAt,
      reason: event.reason,
    }));
    sections.push({
      communityId: community.id,
      communitySlug: community.slug,
      communityName: community.name,
      picks,
      moreCount: Math.max(0, scored.length - picks.length),
    });
  }

  const ideas = rankIdeas({
    interests: profile?.interests ?? [],
    city: profilePrivate?.city ?? null,
    modality: (profilePrivate?.preferences?.modality as "online" | "presencial" | "híbrido" | null | undefined) ?? null,
  });
  const idea: DigestIdea | null = ideas[0]
    ? { title: ideas[0].title, line: ideas[0].line, reason: ideas[0].reason, communitySlug: primary.slug }
    : null;

  return { isoYear, isoWeek, timeZone, sections, idea, weekHref: `/c/${primary.slug}` };
}

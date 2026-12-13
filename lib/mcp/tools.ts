import type { SupabaseClient } from "@supabase/supabase-js";
import { getMemberCommunities, type MemberCommunity } from "@/lib/communities/service";
import { listWeeklyFeed } from "@/lib/feed/service";
import { getEventDetail } from "@/lib/events/service";
import { getGoingCount, listUpcomingRsvps } from "@/lib/rsvp/service";
import { shapeCommunity, shapeEventDetail, shapeRsvp, shapeWeekEvent } from "./shape";

/**
 * Everything a tool handler needs. `supabase` is scoped to the calling
 * member through a short-lived JWT (lib/mcp/auth.ts), so every query below
 * runs under RLS as that member - these functions never decide visibility
 * themselves, the same service layer and policies the app uses do.
 */
export type McpContext = {
  supabase: SupabaseClient;
  userId: string;
};

/**
 * Resolves which community a call applies to: the given id (only if the
 * caller is actually a member - RLS already prevents reading another
 * community's data, but this turns that into the clear tool error the
 * ticket asks for), or the member's only community, or an error naming the
 * ones they'd have to choose from.
 */
async function resolveCommunity(ctx: McpContext, communityId: string | undefined): Promise<MemberCommunity> {
  const memberships = await getMemberCommunities(ctx.supabase);

  if (communityId) {
    const found = memberships.find((community) => community.id === communityId);
    if (!found) {
      throw new Error("you are not a member of that community");
    }
    return found;
  }

  if (memberships.length === 0) {
    throw new Error("you are not a member of any community yet");
  }
  if (memberships.length > 1) {
    const slugs = memberships.map((community) => community.slug).join(", ");
    throw new Error(`you belong to more than one community (${slugs}) - pass community_id`);
  }
  return memberships[0];
}

export async function listMyCommunitiesTool(ctx: McpContext) {
  const communities = await getMemberCommunities(ctx.supabase);
  return { communities: communities.map(shapeCommunity) };
}

export async function getWeekTool(ctx: McpContext, input: { community_id?: string }) {
  const community = await resolveCommunity(ctx, input.community_id);

  const { data: communityRow, error } = await ctx.supabase
    .from("communities")
    .select("time_zone")
    .eq("id", community.id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const timeZone = (communityRow as { time_zone: string } | null)?.time_zone ?? "America/Argentina/Mendoza";

  const events = await listWeeklyFeed(ctx.supabase, community.id, ctx.userId, timeZone);

  return {
    community: { id: community.id, slug: community.slug, name: community.name },
    events: events.map(shapeWeekEvent),
  };
}

export async function getEventTool(ctx: McpContext, input: { event_id: string }) {
  const event = await getEventDetail(ctx.supabase, input.event_id, ctx.userId);
  if (!event) {
    throw new Error("event not found");
  }

  const [{ data: hostProfile }, goingCount] = await Promise.all([
    ctx.supabase.from("profiles").select("display_name").eq("user_id", event.hostId).maybeSingle(),
    getGoingCount(ctx.supabase, event.id),
  ]);

  const hostDisplayName = (hostProfile as { display_name: string | null } | null)?.display_name ?? null;
  return shapeEventDetail(event, hostDisplayName, goingCount);
}

export async function listMyRsvpsTool(ctx: McpContext, input: { community_id?: string }) {
  if (input.community_id) {
    // Throws the same "not a member" error as get_week for a foreign community id.
    await resolveCommunity(ctx, input.community_id);
  }

  const rsvps = await listUpcomingRsvps(ctx.supabase, ctx.userId, input.community_id);
  return { rsvps: rsvps.map(shapeRsvp) };
}

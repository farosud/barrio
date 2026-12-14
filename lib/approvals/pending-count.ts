// Plans waiting for the signed-in member's decision, across every community
// where they can approve (organizers and admins). Runs as the member (RLS),
// so it only ever counts what their own approval queue would show.
import { cache } from "react";
import { canApprove, type MemberRole } from "@/lib/policy";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/supabase/session-user";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/** Pending approvals per community id, for the communities given. */
export async function countPendingApprovals(supabase: SupabaseServerClient, communityIds: string[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (communityIds.length === 0) return counts;
  const { data: approvals, error } = await supabase.from("approvals").select("event_id").eq("status", "pending");
  if (error) throw new Error(error.message);
  const eventIds = (approvals ?? []).map((row) => row.event_id as string);
  if (eventIds.length === 0) return counts;
  const { data: events, error: eventsError } = await supabase
    .from("events")
    .select("community_id")
    .in("community_id", communityIds)
    .in("id", eventIds);
  if (eventsError) throw new Error(eventsError.message);
  for (const event of events ?? []) {
    const id = event.community_id as string;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

/** Total for the tab bar's dot on "vos". 0 for members who can't approve anywhere, without querying approvals. */
export const getPendingApprovalCount = cache(async (): Promise<number> => {
  const supabase = await createClient();
  const user = await getSessionUser(supabase);
  if (!user) return 0;
  // Only the member's own membership rows are needed (no community names): one plain read scoped to them.
  const { data: memberships, error } = await supabase.from("memberships").select("community_id, role").eq("user_id", user.id);
  if (error) throw new Error(error.message);
  const approverCommunityIds = (memberships ?? []).filter((m) => canApprove(m.role as MemberRole)).map((m) => m.community_id as string);
  if (approverCommunityIds.length === 0) return 0;
  const counts = await countPendingApprovals(supabase, approverCommunityIds);
  let total = 0;
  for (const n of counts.values()) total += n;
  return total;
});

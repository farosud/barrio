import type { createClient } from "@/lib/supabase/server";
import { requiresSafetyChecklist, type EventType, type LocationType, type MemberRole } from "@/lib/policy";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type ApprovalDecisionStatus = "pending" | "changes_requested" | "approved" | "rejected" | "not_required";

export type ApprovalQueueItem = {
  eventId: string;
  title: string;
  type: EventType;
  startAt: string;
  maxPeople: number;
  locationType: LocationType;
  hostId: string;
  hostDisplayName: string | null;
  hostRole: MemberRole | null;
  description: string | null;
  /** The street address for an in-person plan, "online" plans have none. */
  address: string | null;
  zone: string | null;
  /** The plan's own link (online room, or the page it was imported from); organizers may read it. */
  linkUrl: string | null;
  needsSafetyChecklist: boolean;
  approvalStatus: ApprovalDecisionStatus;
  reason: string | null;
};

/**
 * Pending proposals for a community's approval queue (ticket 007, mockup
 * 10) - two plain selects plus a small in-memory join, same shape as
 * lib/communities/service.ts's getMemberCommunities(), rather than a
 * PostgREST embed, to keep the result shape simple. RLS already scopes
 * `approvals` to whoever manages the event (organizers/admins of its
 * community, or its own host/co-hosts), so an organizer only ever sees
 * their own community's queue without an explicit community_id filter on
 * that query - the community_id filter below is on `events`, which is
 * where it is actually needed.
 */
export async function listApprovalQueue(
  supabase: SupabaseServerClient,
  communityId: string,
  typeFilter?: EventType,
): Promise<ApprovalQueueItem[]> {
  const { data: approvalRows, error: approvalsError } = await supabase
    .from("approvals")
    .select("event_id, status, reason")
    .in("status", ["pending", "changes_requested"]);
  if (approvalsError) throw new Error(approvalsError.message);
  if (!approvalRows || approvalRows.length === 0) return [];

  const approvalByEventId = new Map(
    approvalRows.map((row) => [row.event_id as string, { status: row.status as ApprovalDecisionStatus, reason: row.reason as string | null }]),
  );

  let eventsQuery = supabase
    .from("events")
    .select("id, type, title, start_at, max_people, location_type, host_id, description, address, zone, source_url")
    .eq("community_id", communityId)
    .in("id", [...approvalByEventId.keys()])
    .order("start_at", { ascending: true });
  if (typeFilter) eventsQuery = eventsQuery.eq("type", typeFilter);

  const { data: eventRows, error: eventsError } = await eventsQuery;
  if (eventsError) throw new Error(eventsError.message);
  if (!eventRows || eventRows.length === 0) return [];

  const hostIds = [...new Set(eventRows.map((e) => e.host_id as string))];

  const [{ data: membershipRows }, { data: profileRows }, { data: linkRows }] = await Promise.all([
    supabase.from("memberships").select("user_id, role").eq("community_id", communityId).in("user_id", hostIds),
    supabase.from("profiles").select("user_id, display_name").in("user_id", hostIds),
    supabase.from("event_online_links").select("event_id, online_url").in("event_id", eventRows.map((e) => e.id as string)),
  ]);
  const onlineUrlByEventId = new Map((linkRows ?? []).map((l) => [l.event_id as string, l.online_url as string]));

  const roleByHostId = new Map((membershipRows ?? []).map((m) => [m.user_id as string, m.role as MemberRole]));
  const nameByHostId = new Map((profileRows ?? []).map((p) => [p.user_id as string, p.display_name as string | null]));

  return eventRows.map((event) => {
    const approval = approvalByEventId.get(event.id as string);
    const hostRole = roleByHostId.get(event.host_id as string) ?? null;
    return {
      eventId: event.id as string,
      title: event.title as string,
      type: event.type as EventType,
      startAt: event.start_at as string,
      maxPeople: event.max_people as number,
      locationType: event.location_type as LocationType,
      hostId: event.host_id as string,
      hostDisplayName: nameByHostId.get(event.host_id as string)?.trim() || null,
      hostRole,
      description: (event.description as string | null)?.trim() || null,
      address: (event.address as string | null)?.trim() || null,
      zone: (event.zone as string | null)?.trim() || null,
      linkUrl: onlineUrlByEventId.get(event.id as string) ?? (event.source_url as string | null) ?? null,
      needsSafetyChecklist: hostRole !== null && requiresSafetyChecklist(hostRole, event.type as EventType),
      approvalStatus: approval?.status ?? "pending",
      reason: approval?.reason ?? null,
    };
  });
}

export type ApprovalDecision = "approve" | "decline" | "request_changes";

/** Calls supabase/migrations/20261213020002_ticket007_decide_approval.sql's decide_approval(). */
export async function decideApproval(
  supabase: SupabaseServerClient,
  eventId: string,
  decision: ApprovalDecision,
  reason: string | null,
): Promise<void> {
  const { error } = await supabase.rpc("decide_approval", {
    p_event_id: eventId,
    p_decision: decision,
    p_reason: reason,
  });
  if (error) throw new Error(error.message);
}

export type ApprovalStatusForProposer = {
  status: ApprovalDecisionStatus;
  reason: string | null;
  decidedAt: string | null;
};

/** The approval record for one event - used on the event detail page so a proposer sees their own status. */
export async function getApprovalStatus(supabase: SupabaseServerClient, eventId: string): Promise<ApprovalStatusForProposer | null> {
  const { data, error } = await supabase
    .from("approvals")
    .select("status, reason, decided_at")
    .eq("event_id", eventId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return { status: data.status as ApprovalDecisionStatus, reason: data.reason, decidedAt: data.decided_at };
}

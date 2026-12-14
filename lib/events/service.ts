import type { createClient } from "@/lib/supabase/server";
import { canReadOnlineUrl, type EventAudience, type EventType, type LocationType, type MemberRole, type RsvpStatus } from "@/lib/policy";
import type { SourceSite } from "./link-import";
import { getSessionUser } from "@/lib/supabase/session-user";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type ProposeEventInput = {
  communityId: string;
  type: EventType;
  title: string;
  description: string | null;
  locationType: LocationType;
  startAt: string;
  maxPeople: number;
  audience: EventAudience;
  endAt?: string | null;
  coverUrl?: string | null;
  address?: string | null;
  zone?: string | null;
  onlineUrl?: string | null;
  tags?: string[];
  repeatWeekly?: boolean;
  repeatCount?: number;
  checklistAcknowledged?: boolean;
  sourceSite?: SourceSite | null;
  sourceUrl?: string | null;
  sourceRaw?: Record<string, unknown> | null;
};

export type ProposedEvent = {
  id: string;
  status: "pending_approval" | "published" | "rejected" | "cancelled";
  startAt: string;
  repeatGroupId: string | null;
};

type EventRow = {
  id: string;
  status: ProposedEvent["status"];
  start_at: string;
  repeat_group_id: string | null;
};

/**
 * Calls supabase/migrations/20261213010002_ticket006_propose_event.sql's
 * propose_event(), which enforces membership, verification, the
 * permission matrix outcome and the safety checklist inside a security
 * definer body (see lib/policy for the same rules mirrored in TypeScript,
 * checked again client/server-side first so the form can show a message
 * before ever calling this). "Repeat weekly" returns one row per
 * occurrence, all sharing the same repeat_group_id.
 */
export async function proposeEvent(supabase: SupabaseServerClient, input: ProposeEventInput): Promise<ProposedEvent[]> {
  const { data, error } = await supabase.rpc("propose_event", {
    p_community_id: input.communityId,
    p_type: input.type,
    p_title: input.title,
    p_description: input.description,
    p_location_type: input.locationType,
    p_start_at: input.startAt,
    p_max_people: input.maxPeople,
    p_audience: input.audience,
    p_end_at: input.endAt ?? null,
    p_cover_url: input.coverUrl ?? null,
    p_address: input.address ?? null,
    p_zone: input.zone ?? null,
    p_online_url: input.onlineUrl ?? null,
    p_tags: input.tags ?? [],
    p_repeat_weekly: input.repeatWeekly ?? false,
    p_repeat_count: input.repeatCount ?? 8,
    p_checklist_acknowledged: input.checklistAcknowledged ?? false,
    p_source_site: input.sourceSite ?? null,
    p_source_url: input.sourceUrl ?? null,
    p_source_raw: input.sourceRaw ?? null,
  });
  if (error) throw new Error(error.message);

  return ((data ?? []) as EventRow[]).map((row) => ({
    id: row.id,
    status: row.status,
    startAt: row.start_at,
    repeatGroupId: row.repeat_group_id,
  }));
}

export type EventDetail = {
  id: string;
  communityId: string;
  hostId: string;
  /**
   * Null when the host's profile can't be read: hidden while pending
   * deletion (profiles RLS) or gone for good after the hard-delete job
   * (spec 3.1's "deleted member who had hosted events" edge case) - the
   * event page falls back to "alguien que ya no está en barrio".
   */
  hostDisplayName: string | null;
  type: EventType;
  title: string;
  description: string | null;
  coverUrl: string | null;
  locationType: LocationType;
  address: string | null;
  zone: string | null;
  startAt: string;
  endAt: string | null;
  maxPeople: number;
  audience: EventAudience;
  tags: string[];
  status: ProposedEvent["status"];
  repeatWeekly: boolean;
  repeatGroupId: string | null;
  sourceUrl: string | null;
  /** Only present when the caller is allowed to read it (RLS: going/host/co-host/organizer-admin). */
  onlineUrl: string | null;
  /** Public within the community (P0G-06). */
  accessibilityNotes: string | null;
  /** RSVP-gated like onlineUrl: only going members, the host, co-hosts, organizers and admins get a row back (P0G-06). */
  whatsappUrl: string | null;
  /** Bumped by update_plan()/cancel_plan_cascade() (tickets 013 and 027) - carried into every ICS export so a calendar app applies an update instead of ignoring it. */
  icsSequence: number;
};

type EventDetailRow = {
  accessibility_notes: string | null;
  id: string;
  community_id: string;
  /** Nullable since P0G-11: `on delete set null` once a hard-deleted host's account is gone. */
  host_id: string | null;
  type: EventType;
  title: string;
  description: string | null;
  cover_url: string | null;
  location_type: LocationType;
  address: string | null;
  zone: string | null;
  start_at: string;
  end_at: string | null;
  max_people: number;
  audience: EventAudience;
  tags: string[];
  status: ProposedEvent["status"];
  repeat_weekly: boolean;
  repeat_group_id: string | null;
  source_url: string | null;
  ics_sequence: number;
};

/**
 * An event by id, with its online_url if (and only if) RLS on
 * event_online_links lets the caller's session read it - never filtered in
 * application code, so there is nothing here that could leak it by
 * accident (ticket 006 acceptance: "online_url is only returned to
 * members who RSVP'd going, the host and organisers").
 *
 * `address` is a plain column on `events` (not RLS-gated like
 * online_url - there is no separate table for it), so the "exact address
 * hidden until RSVP" acceptance criterion is enforced here instead: masked
 * to null for anyone who isn't going, hosting, co-hosting or
 * organizing/admin-ing, using the exact same rule as online_url
 * (canReadOnlineUrl - see lib/policy/visibility.ts). Any future surface
 * that lists events (the ticket 008 feed) must apply the same masking.
 *
 * `callerUserId`, when given, skips the `supabase.auth.getUser()` call -
 * needed by the MCP server (ticket 011, lib/mcp), whose per-request
 * Supabase client carries a short-lived custom JWT rather than a real
 * GoTrue session, so `auth.getUser()` (which calls GoTrue's own `/user`
 * endpoint) does not work against it. The caller is already known there
 * from the personal access token, so it is passed straight through.
 */
export async function getEventDetail(
  supabase: SupabaseServerClient,
  eventId: string,
  callerUserId?: string,
): Promise<EventDetail | null> {
  const { data, error } = await supabase
    .from("events")
    .select(
      "id, community_id, host_id, type, title, description, cover_url, location_type, address, zone, start_at, end_at, max_people, audience, tags, status, repeat_weekly, repeat_group_id, source_url, ics_sequence, accessibility_notes",
    )
    .eq("id", eventId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;

  const row = data as EventDetailRow;

  const userId = callerUserId ?? (await getSessionUser(supabase))?.id;

  // Everything about this plan and this caller is read in one go (the second batch used to wait for the first).
  const [{ data: linkRow }, { data: whatsappRow }, { data: hostProfileRow }, membershipResult, cohostResult, rsvpResult] = await Promise.all([
    supabase.from("event_online_links").select("online_url").eq("event_id", eventId).maybeSingle(),
    supabase.from("event_whatsapp_links").select("whatsapp_url").eq("event_id", eventId).maybeSingle(),
    row.host_id ? supabase.from("profiles").select("display_name").eq("user_id", row.host_id).maybeSingle() : Promise.resolve({ data: null }),
    userId ? supabase.from("memberships").select("role").eq("community_id", row.community_id).eq("user_id", userId).maybeSingle() : Promise.resolve({ data: null }),
    userId ? supabase.from("event_cohosts").select("user_id").eq("event_id", eventId).eq("user_id", userId).maybeSingle() : Promise.resolve({ data: null }),
    userId ? supabase.from("rsvps").select("status").eq("event_id", eventId).eq("user_id", userId).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  const role = (membershipResult.data as { role: string } | null)?.role;
  const managesEvent = Boolean(userId) && (row.host_id === userId || Boolean(cohostResult.data) || role === "organizer" || role === "admin");
  const rsvpStatus: RsvpStatus | null = (rsvpResult.data as { status: RsvpStatus } | null)?.status ?? null;

  const canReadAddress = canReadOnlineUrl({ rsvpStatus, managesEvent });

  return {
    id: row.id,
    communityId: row.community_id,
    hostId: row.host_id ?? "",
    hostDisplayName: (hostProfileRow as { display_name: string | null } | null)?.display_name ?? null,
    type: row.type,
    title: row.title,
    description: row.description,
    coverUrl: row.cover_url,
    locationType: row.location_type,
    address: row.location_type !== "online" && canReadAddress ? row.address : null,
    zone: row.zone,
    startAt: row.start_at,
    endAt: row.end_at,
    maxPeople: row.max_people,
    audience: row.audience,
    tags: row.tags,
    status: row.status,
    repeatWeekly: row.repeat_weekly,
    repeatGroupId: row.repeat_group_id,
    sourceUrl: row.source_url,
    onlineUrl: (linkRow as { online_url: string } | null)?.online_url ?? null,
    accessibilityNotes: row.accessibility_notes,
    whatsappUrl: (whatsappRow as { whatsapp_url: string } | null)?.whatsapp_url ?? null,
    icsSequence: row.ics_sequence,
  };
}

/** True when `userId` is a co-host of `eventId` (ticket 013: co-hosts may edit/cancel like the host). */
export async function isEventCohost(supabase: SupabaseServerClient, eventId: string, userId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("event_cohosts")
    .select("user_id")
    .eq("event_id", eventId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return Boolean(data);
}

/**
 * The event's own host's role in the community - lib/policy's permission
 * matrix is keyed by the proposer's role, not necessarily whoever is
 * editing (ticket 013: an organizer editing a member's event must still
 * respect what that member's role allows when changing the type).
 */
export async function getHostRole(supabase: SupabaseServerClient, communityId: string, hostId: string): Promise<MemberRole> {
  const { data, error } = await supabase
    .from("memberships")
    .select("role")
    .eq("community_id", communityId)
    .eq("user_id", hostId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return ((data as { role: MemberRole } | null)?.role ?? "member") as MemberRole;
}

export type UpdatePlanInput = {
  title: string;
  description: string | null;
  type: EventType;
  startAt: string;
  endAt?: string | null;
  locationType: LocationType;
  address?: string | null;
  onlineUrl?: string | null;
  maxPeople: number;
};

/**
 * Calls supabase/migrations/20261213080001_ticket013_update_plan.sql's
 * update_plan() (named to avoid colliding with ticket 010's own
 * cancel_event()/set_rsvp() on a parallel branch - see that migration's
 * comment), which re-checks manages_event(), the going count against the
 * new max_people, the online_url rules and - when the type changed -
 * re-evaluates the permission outcome for the event's host (see that
 * migration's comment for why a type change can send a published event
 * back to pending_approval). Editing one occurrence of a weekly repeat
 * only ever touches that occurrence's own row.
 */
export async function updatePlan(supabase: SupabaseServerClient, eventId: string, input: UpdatePlanInput): Promise<void> {
  const { error } = await supabase.rpc("update_plan", {
    p_event_id: eventId,
    p_title: input.title,
    p_description: input.description,
    p_type: input.type,
    p_start_at: input.startAt,
    p_end_at: input.endAt ?? null,
    p_location_type: input.locationType,
    p_max_people: input.maxPeople,
    p_address: input.address ?? null,
    p_online_url: input.onlineUrl ?? null,
  });
  if (error) throw new Error(error.message);
}

/**
 * Calls supabase/migrations/20261213080002_ticket013_cancel_plan_cascade.sql's
 * cancel_plan_cascade() (named to avoid colliding with ticket 010's own
 * cancel_event() on a parallel branch - see that migration's comment):
 * marks the event cancelled, cancels every going/maybe/waitlist RSVP (no
 * waitlist promotion), revokes any pending/visible scout invite, and
 * writes an in-app notification for everyone who was going, maybe,
 * waitlisted, or had a visible scout invite.
 */
export async function cancelPlanCascade(supabase: SupabaseServerClient, eventId: string, note: string | null): Promise<void> {
  const { error } = await supabase.rpc("cancel_plan_cascade", { p_event_id: eventId, p_note: note });
  if (error) throw new Error(error.message);
}

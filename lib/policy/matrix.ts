import type { EventPermissionOutcome, EventType, MemberRole } from "./types";

/**
 * Fixed default event permission matrix (spec section 3.5). No per-community
 * editing in P0a - see AGENTS.md ("Never build per-community permission
 * matrix editing in P0a").
 *
 * The full spec lives outside this repo; the matrix below encodes the one
 * concrete rule ticket 005 states explicitly - members publish casual
 * meetups immediately, need approval for workshops and dinners, and cannot
 * create paid, home or trip events - and extends it to every other P0a
 * event type and role with the same shape (wider trust publishes more,
 * nobody can self-serve paid events yet because payments are P2). Emi
 * should confirm this matches spec section 3.5 before it ships past review.
 */
const EVENT_PERMISSION_MATRIX: Record<MemberRole, Record<EventType, EventPermissionOutcome>> = {
  member: {
    casual_meetup: "publish",
    group_call: "publish",
    podcast_live: "pending",
    dinner: "pending",
    workshop: "pending",
    home: "none",
    trip: "none",
    paid: "none",
  },
  trusted_host: {
    casual_meetup: "publish",
    group_call: "publish",
    podcast_live: "publish",
    dinner: "publish",
    workshop: "publish",
    home: "pending",
    trip: "pending",
    paid: "none",
  },
  organizer: {
    casual_meetup: "publish",
    group_call: "publish",
    podcast_live: "publish",
    dinner: "publish",
    workshop: "publish",
    home: "publish",
    trip: "publish",
    paid: "none",
  },
  admin: {
    casual_meetup: "publish",
    group_call: "publish",
    podcast_live: "publish",
    dinner: "publish",
    workshop: "publish",
    home: "publish",
    trip: "publish",
    paid: "none",
  },
};

/** The permission outcome for a role proposing an event of a given type. */
export function getEventPermission(role: MemberRole, eventType: EventType): EventPermissionOutcome {
  return EVENT_PERMISSION_MATRIX[role][eventType];
}

/** True when the role can publish the event type immediately (no approval step). */
export function canPublishImmediately(role: MemberRole, eventType: EventType): boolean {
  return getEventPermission(role, eventType) === "publish";
}

/** True when the role can propose the event type at all (publish or pending). */
export function canProposeEventType(role: MemberRole, eventType: EventType): boolean {
  return getEventPermission(role, eventType) !== "none";
}

/** True when the role can decide pending events in the approval queue. */
export function canApprove(role: MemberRole): boolean {
  return role === "organizer" || role === "admin";
}

/**
 * True when `actorRole` can change a member's role to or from `targetRole`.
 * Organizers and admins manage roles below admin; only an admin can grant
 * or change the admin role itself (spec section 3.5, ticket 005).
 */
export function canManageRole(actorRole: MemberRole, targetRole: MemberRole): boolean {
  if (actorRole === "admin") return true;
  if (actorRole === "organizer") return targetRole !== "admin";
  return false;
}

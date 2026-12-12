import type { EventPermissionOutcome, EventType, MemberRole } from "./types";

/**
 * Fixed default event permission matrix, copied cell by cell from spec
 * section 3.5 (event permission matrix). No per-community editing in P0a,
 * see AGENTS.md ("Never build per-community permission matrix editing in
 * P0a").
 *
 * Event types in the spec matrix map to: casual_meetup, workshop, dinner
 * (dinner, supper club, tasting), paid, home (private home event), trip
 * (off-site trip or retreat). "Recurring series" is not an event type in
 * P0a: "repeat weekly" is a flag on an event (series are P1). Member-only
 * and singles night are not P0a types. group_call and podcast_live are not
 * in spec 3.5; Emi added them on 12 Dec 2026 (ticket 006) and they follow
 * the casual meetup / workshop shape: calls publish for everyone, live
 * sessions need approval for plain members.
 *
 * Paid events can be listed per the matrix, but selling tickets is P2.
 */
const EVENT_PERMISSION_MATRIX: Record<MemberRole, Record<EventType, EventPermissionOutcome>> = {
  member: {
    casual_meetup: "publish",
    group_call: "publish",
    podcast_live: "pending",
    dinner: "pending",
    workshop: "pending",
    home: "none",
    trip: "suggest",
    paid: "suggest",
  },
  trusted_host: {
    casual_meetup: "publish",
    group_call: "publish",
    podcast_live: "publish",
    dinner: "publish",
    workshop: "publish",
    home: "pending",
    trip: "pending",
    paid: "pending",
  },
  organizer: {
    casual_meetup: "publish",
    group_call: "publish",
    podcast_live: "publish",
    dinner: "publish",
    workshop: "publish",
    home: "publish",
    trip: "publish",
    paid: "publish",
  },
  admin: {
    casual_meetup: "publish",
    group_call: "publish",
    podcast_live: "publish",
    dinner: "publish",
    workshop: "publish",
    home: "publish",
    trip: "publish",
    paid: "publish",
  },
};

/** Event types that need the safety checklist before they go out (spec 3.5). */
const CHECKLIST_EVENT_TYPES: ReadonlySet<EventType> = new Set<EventType>(["home", "trip"]);

/** The permission outcome for a role proposing an event of a given type. */
export function getEventPermission(role: MemberRole, eventType: EventType): EventPermissionOutcome {
  return EVENT_PERMISSION_MATRIX[role][eventType];
}

/** True when the role can publish the event type immediately (no approval step). */
export function canPublishImmediately(role: MemberRole, eventType: EventType): boolean {
  return getEventPermission(role, eventType) === "publish";
}

/** True when the role can propose the event type (publish or pending approval). */
export function canProposeEventType(role: MemberRole, eventType: EventType): boolean {
  const outcome = getEventPermission(role, eventType);
  return outcome === "publish" || outcome === "pending";
}

/** True when the role can only suggest the event type as an idea. */
export function canSuggestEventType(role: MemberRole, eventType: EventType): boolean {
  return getEventPermission(role, eventType) === "suggest";
}

/**
 * True when a proposal of this type by this role needs the safety checklist:
 * home events and trips, for everyone who can propose them, except an admin
 * publishing a trip (spec 3.5: "Publish now").
 */
export function requiresSafetyChecklist(role: MemberRole, eventType: EventType): boolean {
  if (!CHECKLIST_EVENT_TYPES.has(eventType) || !canProposeEventType(role, eventType)) return false;
  return !(role === "admin" && eventType === "trip");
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

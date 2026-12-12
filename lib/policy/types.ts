// Shared types for the fixed P0a permission matrix (spec section 3.5) and
// visibility checks. Every surface (app, route handlers, MCP server) reads
// permission and visibility decisions from this module instead of
// re-implementing a check - see AGENTS.md.

/** Membership roles. Custom per-community roles are P0b. */
export type MemberRole = "member" | "trusted_host" | "organizer" | "admin";

/** P0a event types covered by the fixed permission matrix. */
export type EventType =
  | "casual_meetup"
  | "dinner"
  | "workshop"
  | "home"
  | "trip"
  | "paid"
  | "group_call"
  | "podcast_live";

/**
 * What happens when a member of a given role proposes an event of a given
 * type: it publishes immediately, it is saved pending approval, it can only
 * be suggested (as an idea for an organizer to pick up), or the member cannot
 * do anything with that event type. Home events and trips also need the
 * safety checklist, see requiresSafetyChecklist.
 */
export type EventPermissionOutcome = "publish" | "pending" | "suggest" | "none";

export type LocationType = "in_person" | "online" | "hybrid";

export type EventAudience = "everyone" | "scout";

export type RsvpStatus = "going" | "maybe" | "waitlist" | "not_going" | "cancelled";

import type { RsvpStatus } from "./types";

/**
 * Mirrors the `event_online_links` row level security policy (see
 * supabase/migrations/20261212210007_rls_policies.sql): only a "going"
 * RSVP, the host, a co-host, or a community organizer/admin can read
 * `online_url`. Route handlers and the read-only MCP server use this to
 * decide whether to include the link in a response, in addition to - never
 * instead of - the database enforcing it.
 */
export function canReadOnlineUrl(member: { rsvpStatus: RsvpStatus | null; managesEvent: boolean }): boolean {
  return member.rsvpStatus === "going" || member.managesEvent;
}

/**
 * Mirrors get_visible_social_links(): a handle is visible to someone other
 * than its owner only when the owner turned its visibility toggle on, they
 * share a community, and neither has blocked the other.
 */
export function canReadSocialHandle(viewer: {
  isOwner: boolean;
  handleVisible: boolean;
  sharesCommunity: boolean;
  isBlocked: boolean;
}): boolean {
  if (viewer.isOwner) return true;
  if (viewer.isBlocked) return false;
  return viewer.handleVisible && viewer.sharesCommunity;
}

/**
 * Private profile fields (agent summary, preferences, zones, availability,
 * the scout switch, and handles before their visibility toggle) are never
 * visible to anyone but the owner - see profile_private's RLS policy.
 */
export function canReadPrivateProfileField(viewer: { isOwner: boolean }): boolean {
  return viewer.isOwner;
}

/**
 * Ticket 014: the one rule every "bloquear" entry point (host line,
 * attendee list, feedback's see-again list, a member's profile) must
 * agree on before even showing the confirmation step - mirrors
 * block_user()'s own self-block check
 * (supabase/migrations/20261213110001_ticket014_block_user.sql), which
 * stays the enforcement point; this is what lets the UI skip the round
 * trip for the one case that can never succeed.
 */
export function canBlockUser(viewer: { actorId: string; targetId: string }): boolean {
  return viewer.actorId !== viewer.targetId;
}

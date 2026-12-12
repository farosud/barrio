import { getEventPermission } from "./matrix";
import type { EventPermissionOutcome, EventType, MemberRole } from "./types";

/**
 * Ticket 003: unverified members can browse but cannot RSVP or propose.
 * "Verified" means our own `users.email_verified_at` (set after a
 * successful supabase.auth.verifyOtp() in lib/auth) - not Supabase Auth's
 * own `email_confirmed_at`, which GoTrue sets automatically at sign-up in
 * this app's configuration. Every surface that lets a member RSVP or
 * propose must check these functions server-side, in addition to whatever
 * RLS insert policies tickets 006/008 add for those features.
 */
export function canRsvp(member: { emailVerified: boolean }): boolean {
  return member.emailVerified;
}

/**
 * The event permission matrix outcome, with the verification gate applied
 * first: an unverified member gets "none" regardless of role or event type.
 */
export function getEffectiveEventPermission(
  member: { role: MemberRole; emailVerified: boolean },
  eventType: EventType,
): EventPermissionOutcome {
  if (!member.emailVerified) return "none";
  return getEventPermission(member.role, eventType);
}

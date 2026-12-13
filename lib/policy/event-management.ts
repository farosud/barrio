import type { MemberRole } from "./types";

/**
 * Who may edit or cancel a proposed event (ticket 013): the host, a
 * co-host, or a community organizer/admin - the exact same set of people
 * who can already read its online link and decide its approval, mirrored
 * from the `manages_event()` row level security helper (see
 * supabase/migrations/20261212210005_approvals_rsvps.sql and
 * update_plan()/cancel_plan_cascade(), which re-check this again inside their
 * security definer bodies). A plain member or trusted host who neither
 * hosts nor co-hosts the event cannot edit or cancel it.
 */
export function canManageEvent(member: { role: MemberRole; isHost: boolean; isCohost: boolean }): boolean {
  return member.isHost || member.isCohost || member.role === "organizer" || member.role === "admin";
}

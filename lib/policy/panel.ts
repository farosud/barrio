import { canManageRole } from "./matrix";
import type { MemberRole } from "./types";

/**
 * Ticket 023: pure mirror of the panel rules the SQL functions enforce
 * (supabase/migrations/20261213180002_ticket023_panel_functions.sql), so the
 * UI only offers what the database will accept. The database is still the
 * authority: every function re-checks everything.
 */

export const SUSPENSION_DAYS = [7, 30] as const;
export type SuspensionDays = (typeof SUSPENSION_DAYS)[number];

/** Only organizers and admins open the panel. */
export function canOpenPanel(role: MemberRole): boolean {
  return role === "organizer" || role === "admin";
}

/** Settings, removal and reinstatement are admin-only. */
export function canEditSettings(role: MemberRole): boolean {
  return role === "admin";
}

/**
 * P0 gap (3.5 action matrix, "export data: Admin: Full community export"):
 * the members/attendance/feedback CSVs are admin-only, organizers excluded
 * (same rule as canEditSettings). The UI must not even show the download
 * links to an organizer, and the route re-checks this independently.
 */
export function canExportCommunity(role: MemberRole): boolean {
  return role === "admin";
}

export function canRemoveMember(actorRole: MemberRole, targetUserId: string, actorUserId: string): boolean {
  return actorRole === "admin" && targetUserId !== actorUserId;
}

/** 7 days for organizers (members and trusted hosts only), 7 or 30 for admins; never yourself. */
export function suspensionOptions(
  actorRole: MemberRole,
  actorUserId: string,
  targetRole: MemberRole,
  targetUserId: string,
): SuspensionDays[] {
  if (actorUserId === targetUserId) return [];
  if (actorRole === "admin") return [...SUSPENSION_DAYS];
  if (actorRole === "organizer" && (targetRole === "member" || targetRole === "trusted_host")) return [7];
  return [];
}

/** Whoever may suspend someone may also lift it (organizers only for members and trusted hosts). */
export function canLiftSuspension(actorRole: MemberRole, targetRole: MemberRole): boolean {
  if (actorRole === "admin") return true;
  return actorRole === "organizer" && (targetRole === "member" || targetRole === "trusted_host");
}

/** The roles the actor may assign to the target (ticket 005's rules: roles below admin, admins everything). */
export function assignableRoles(actorRole: MemberRole, actorUserId: string, targetRole: MemberRole, targetUserId: string): MemberRole[] {
  if (actorUserId === targetUserId) return [];
  if (!canOpenPanel(actorRole)) return [];
  if (!canManageRole(actorRole, targetRole)) return [];
  const all: MemberRole[] = ["member", "trusted_host", "organizer", "admin"];
  return all.filter((role) => role !== targetRole && canManageRole(actorRole, role));
}

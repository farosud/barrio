import { canManageRole } from "./matrix";
import type { MemberRole } from "./types";

/**
 * Pure mirror of supabase/migrations/20261212230001_005_role_changes.sql's
 * change_member_role(): every rule the SQL function enforces, checked here
 * first so the UI can show the right message before round-tripping to the
 * database, and unit tested against the same cases as
 * supabase/tests/role_changes_test.sql so the two can't drift apart.
 *
 * Uses canManageRole() from ./matrix (spec 3.5, not changed by ticket 005)
 * for "who can touch which role" - this module only adds the rules that
 * are about the *change* itself: self-change, the last admin, and the
 * reason.
 */
export type RoleChangeDenialReason =
  | "not_manager"
  | "cannot_manage_role"
  | "self_change"
  | "last_admin"
  | "reason_required";

export type RoleChangeDecision = { allowed: true } | { allowed: false; reason: RoleChangeDenialReason };

export type RoleChangeInput = {
  actorUserId: string;
  actorRole: MemberRole;
  targetUserId: string;
  targetRole: MemberRole;
  newRole: MemberRole;
  reason: string;
  /** True when `targetUserId` is currently the community's only admin. */
  targetIsLastAdmin: boolean;
};

const DENY = (reason: RoleChangeDenialReason): RoleChangeDecision => ({ allowed: false, reason });

/** Whether `actorRole` may change `targetUserId` from `targetRole` to `newRole`, and why not if not. */
export function canChangeRole(input: RoleChangeInput): RoleChangeDecision {
  if (input.reason.trim().length === 0) return DENY("reason_required");
  if (input.actorUserId === input.targetUserId) return DENY("self_change");
  if (input.actorRole !== "organizer" && input.actorRole !== "admin") return DENY("not_manager");
  if (!canManageRole(input.actorRole, input.targetRole)) return DENY("cannot_manage_role");
  if (!canManageRole(input.actorRole, input.newRole)) return DENY("cannot_manage_role");
  if (input.targetRole === "admin" && input.newRole !== "admin" && input.targetIsLastAdmin) {
    return DENY("last_admin");
  }
  return { allowed: true };
}

/** Convenience boolean form of canChangeRole(), for call sites that don't need the denial reason. */
export function isRoleChangeAllowed(input: RoleChangeInput): boolean {
  return canChangeRole(input).allowed;
}

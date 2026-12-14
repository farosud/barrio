import type { MemberRole } from "./types";

/**
 * P0 gap: invite limits per month (spec 3.5's "full action matrix", row
 * "invite people"). Pure mirror of the SQL rule
 * (supabase/migrations/20261214120001_p0gap_invite_limits.sql's
 * monthly_invite_limit()), so the UI can preview a limit without a round
 * trip - the database is still the authority, redeem_invite() re-checks
 * everything.
 *
 * Counts distinct people who join through a member's links in a calendar
 * month, not links created (one link can be reused up to max_uses times).
 * null means unlimited.
 */
export function monthlyInviteLimit(role: MemberRole): number | null {
  if (role === "member") return 5;
  if (role === "trusted_host") return 20;
  return null;
}

export type InviteQuota = {
  /** Whether the community enforces invite limits at all (the admin toggle). */
  enabled: boolean;
  /** null = unlimited (organizer/admin, or the toggle is off). */
  monthlyLimit: number | null;
  used: number;
  /** null = unlimited. Never negative. */
  remaining: number | null;
};

/** The remaining count for "te quedan N invitaciones este mes", never negative; null stays unlimited. */
export function inviteQuotaRemaining(monthlyLimit: number | null, used: number): number | null {
  if (monthlyLimit === null) return null;
  return Math.max(monthlyLimit - used, 0);
}

/** Pure quota, given a role, the toggle and how many people already joined this month - same shape get_monthly_invite_quota() returns. */
export function computeInviteQuota(role: MemberRole, enabled: boolean, used: number): InviteQuota {
  const cap = monthlyInviteLimit(role);
  if (!enabled || cap === null) {
    return { enabled, monthlyLimit: null, used, remaining: null };
  }
  return { enabled, monthlyLimit: cap, used, remaining: inviteQuotaRemaining(cap, used) };
}

/** "te quedan N invitaciones este mes" / "invitaciones sin límite este mes" - the invites page's own copy. */
export function inviteQuotaMessage(quota: InviteQuota): string {
  if (quota.remaining === null) return "invitaciones sin límite este mes.";
  if (quota.remaining === 0) return "llegaste al límite de invitaciones de este mes.";
  if (quota.remaining === 1) return "te queda 1 invitación este mes.";
  return `te quedan ${quota.remaining} invitaciones este mes.`;
}

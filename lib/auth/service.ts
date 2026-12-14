import type { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type InviteRedemptionReason =
  | "not_found"
  | "expired"
  | "revoked"
  | "maxed_out"
  // Ticket 018: the link belongs to a wave that has not opened, closed, or is full.
  | "not_open_yet"
  | "wave_closed"
  | "wave_full"
  // P0 gap: the invite's own creator is at their monthly invite cap (spec 3.5).
  | "inviter_capped";

export type InviteRedemptionResult =
  | { attempted: false }
  | { attempted: true; joined: true; communityName: string; communitySlug: string }
  | { attempted: true; joined: false; reason: InviteRedemptionReason };

export type CompleteVerificationResult = {
  userId: string;
  invite: InviteRedemptionResult;
};

/**
 * Runs after a Supabase Auth email OTP has already been verified
 * (supabase.auth.verifyOtp() or exchangeCodeForSession() succeeded, so the
 * client holds a live session) - ticket 003's own verification flag
 * (users.email_verified_at) and invite redemption both happen here so the
 * 6-digit-code path and the magic-link path behave identically.
 */
export async function completeEmailVerification(
  supabase: SupabaseServerClient,
  inviteCode: string | null,
): Promise<CompleteVerificationResult> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    throw new Error("completeEmailVerification called without a verified session");
  }
  const userId = userData.user.id;

  await supabase.from("users").update({ email_verified_at: new Date().toISOString() }).eq("id", userId);

  if (!inviteCode) {
    return { userId, invite: { attempted: false } };
  }

  const { data, error } = await supabase.rpc("redeem_invite", { invite_code: inviteCode }).single();
  if (error || !data) {
    return { userId, invite: { attempted: false } };
  }

  const result = data as {
    joined: boolean;
    reason: InviteRedemptionReason | null;
    community_name: string | null;
    community_slug: string | null;
  };

  if (result.joined) {
    return {
      userId,
      invite: {
        attempted: true,
        joined: true,
        communityName: result.community_name ?? "",
        communitySlug: result.community_slug ?? "",
      },
    };
  }

  const reason = result.reason ?? "not_found";
  if (reason === "not_open_yet") {
    // They followed a link to a wave that has not opened and just made an
    // account for it: put them on that wave's list so the opening tells them
    // ("ya entrás"). Best effort - the invite page offers the same button.
    await supabase.rpc("wait_for_wave", { p_invite_code: inviteCode });
  }

  return {
    userId,
    invite: { attempted: true, joined: false, reason },
  };
}

/**
 * Spec 3.1 / P0G-11: "signing in restores the account" - called right
 * after a session exists (the same moment completeEmailVerification
 * above runs), from both the password sign-in action and the magic-link/
 * OAuth callback. Calls cancel_account_deletion(), which is a no-op
 * (returns false) for the overwhelming majority of sign-ins, where
 * deletion_requested_at was never set. Emi wants the restore itself
 * silent and automatic, never a confirmation step - the caller shows a
 * screen (/account-restored) afterward only when this returns true, so
 * the member still finds out, just not as a "are you sure" gate.
 */
export async function restoreAccountIfPending(supabase: SupabaseServerClient): Promise<boolean> {
  const { data, error } = await supabase.rpc("cancel_account_deletion");
  if (error) return false;
  return data === true;
}

/** "pedile un link nuevo a quien te invitó" - the one copy for every invalid/expired/revoked/maxed-out invite code. */
export const INVITE_INVALID_MESSAGE = "pedile un link nuevo a quien te invitó";

/**
 * Where to send someone whose invite did not join them. A wave link
 * (ticket 018) goes back to the invite page, which says whether the wave has
 * not opened, closed or filled up; an inviter at their monthly cap (P0 gap,
 * spec 3.5) gets its own code so onboarding shows a message that doesn't
 * blame the invitee; any other reason keeps the old route.
 */
export function inviteFailureLocation(inviteCode: string, reason: InviteRedemptionReason): string {
  if (reason === "not_open_yet") return `/invite/${encodeURIComponent(inviteCode)}?wait=waiting`;
  if (reason === "wave_closed" || reason === "wave_full") return `/invite/${encodeURIComponent(inviteCode)}`;
  if (reason === "inviter_capped") return "/onboarding?error=invite_capped";
  return "/onboarding?error=invite_invalid";
}

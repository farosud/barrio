import type { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type InviteRedemptionReason = "not_found" | "expired" | "revoked" | "maxed_out";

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

  return {
    userId,
    invite: { attempted: true, joined: false, reason: result.reason ?? "not_found" },
  };
}

/** "pedile un link nuevo a quien te invitó" - the one copy for every invalid/expired/revoked/maxed-out invite code. */
export const INVITE_INVALID_MESSAGE = "pedile un link nuevo a quien te invitó";

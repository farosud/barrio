import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { completeEmailVerification, inviteFailureLocation, restoreAccountIfPending } from "@/lib/auth/service";

// Handles every Supabase Auth redirect that lands here with a PKCE `code`:
// the magic-link alternative to the 6-digit code (ticket 003), Google
// OAuth (when enabled), and the password recovery link (?next=/reset-password).
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const invite = url.searchParams.get("invite");
  const next = url.searchParams.get("next");

  if (!code) {
    return NextResponse.redirect(new URL("/sign-in?error=link_expired", url.origin));
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(new URL("/sign-in?error=link_expired", url.origin));
  }

  if (next === "/reset-password") {
    return NextResponse.redirect(new URL("/reset-password", url.origin));
  }

  // P0G-11: covers the Google OAuth sign-in for a returning member. A
  // brand-new sign-up's own verification link reaches here too, but
  // deletion_requested_at can never be set on an account that was just
  // created, so this is a harmless no-op for that path.
  if (await restoreAccountIfPending(supabase)) {
    return NextResponse.redirect(new URL("/account-restored", url.origin));
  }

  const result = await completeEmailVerification(supabase, invite);

  if (result.invite.attempted && !result.invite.joined && invite) {
    return NextResponse.redirect(new URL(inviteFailureLocation(invite, result.invite.reason), url.origin));
  }

  return NextResponse.redirect(new URL("/onboarding", url.origin));
}

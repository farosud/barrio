import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { completeEmailVerification, inviteFailureLocation } from "@/lib/auth/service";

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

  const result = await completeEmailVerification(supabase, invite);

  if (result.invite.attempted && !result.invite.joined && invite) {
    return NextResponse.redirect(new URL(inviteFailureLocation(invite, result.invite.reason), url.origin));
  }

  return NextResponse.redirect(new URL("/onboarding", url.origin));
}

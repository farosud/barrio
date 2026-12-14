"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isGoogleOAuthEnabled } from "@/lib/supabase/env";
import { CONDUCT_VERSION, isValidPassword, meetsAgeRequirement, meetsConductRequirement } from "@/lib/policy";
import { completeEmailVerification, inviteFailureLocation, restoreAccountIfPending } from "./service";
import { isSkipEmailConfirmEnabled } from "./skip-email-confirm-flag";
import { confirmAuthEmail, createAuthAdminClient, createConfirmedUser, hasAuthAdminKey, sessionOwnsEmail } from "./skip-email-confirm";

async function origin(): Promise<string> {
  const h = await headers();
  return h.get("origin") ?? "http://127.0.0.1:3000";
}

function inviteQuery(inviteCode: string | null): string {
  return inviteCode ? `&invite=${encodeURIComponent(inviteCode)}` : "";
}

/** The callback URL GoTrue redirects to once the email link/OTP is confirmed, carrying the invite code if any. */
async function callbackUrl(inviteCode: string | null): Promise<string> {
  const params = inviteCode ? `?invite=${encodeURIComponent(inviteCode)}` : "";
  return `${await origin()}/auth/callback${params}`;
}

export async function signUpAction(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const ageConfirmed = formData.get("age_confirmed") === "on";
  const conductAccepted = formData.get("conduct_accepted") === "on";
  const inviteCode = (formData.get("invite") as string | null) || null;

  if (!meetsAgeRequirement(ageConfirmed)) {
    redirect(`/sign-up?error=age_not_confirmed${inviteQuery(inviteCode)}`);
  }
  if (!meetsConductRequirement(conductAccepted)) {
    redirect(`/sign-up?error=conduct_not_accepted${inviteQuery(inviteCode)}`);
  }
  if (!isValidPassword(password)) {
    redirect(`/sign-up?error=weak_password${inviteQuery(inviteCode)}`);
  }

  const supabase = await createClient();

  // Test-only (AUTH_SKIP_EMAIL_CONFIRM=1, never in Vercel production): create
  // the account already confirmed, sign in, and go straight to onboarding.
  if (isSkipEmailConfirmEnabled()) {
    const metadata = { is_adult_confirmed: true, conduct_accepted: true, conduct_version: CONDUCT_VERSION };
    if (hasAuthAdminKey()) {
      const created = await createConfirmedUser(createAuthAdminClient(), { email, password, metadata });
      if (!created.ok) {
        redirect(`/sign-up?error=${created.code}${inviteQuery(inviteCode)}`);
      }
    } else {
      // No service role key in this environment (the Mac live build has none):
      // the normal signUp() is enough, because this project's auth autoconfirms
      // new accounts (mailer_autoconfirm), and the session it returns lets the
      // member mark their own row verified below. No code email is sent either way.
      const { error: signUpError } = await supabase.auth.signUp({ email, password, options: { data: metadata } });
      if (signUpError) {
        const message = signUpError.message.toLowerCase();
        const code = message.includes("already registered") ? "email_in_use" : message.includes("email") ? "invalid_email" : "signup_failed";
        redirect(`/sign-up?error=${code}${inviteQuery(inviteCode)}`);
      }
    }
    const { data: sessionData } = await supabase.auth.getUser();
    if (!sessionData.user) {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) {
        redirect(`/sign-in?email=${encodeURIComponent(email)}`);
      }
    }
    const result = await completeEmailVerification(supabase, inviteCode);
    if (result.invite.attempted && !result.invite.joined && inviteCode) {
      redirect(inviteFailureLocation(inviteCode, result.invite.reason));
    }
    redirect("/onboarding");
  }

  const { error: signUpError } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { is_adult_confirmed: true, conduct_accepted: true, conduct_version: CONDUCT_VERSION } },
  });

  if (signUpError) {
    const code = signUpError.message.toLowerCase().includes("already registered")
      ? "email_in_use"
      : signUpError.message.toLowerCase().includes("email")
        ? "invalid_email"
        : "signup_failed";
    redirect(`/sign-up?error=${code}${inviteQuery(inviteCode)}`);
  }

  await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: await callbackUrl(inviteCode) },
  });

  redirect(`/verify?email=${encodeURIComponent(email)}${inviteQuery(inviteCode)}`);
}

export async function resendCodeAction(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "").trim();
  const inviteCode = (formData.get("invite") as string | null) || null;

  const supabase = await createClient();
  await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: await callbackUrl(inviteCode) },
  });

  redirect(`/verify?email=${encodeURIComponent(email)}${inviteQuery(inviteCode)}&sent=1`);
}

/**
 * Test-only "saltar verificación (modo prueba)" on /verify, for accounts
 * created before AUTH_SKIP_EMAIL_CONFIRM was turned on. Only confirms the
 * signed-in account that owns the email on the screen.
 */
export async function skipEmailConfirmAction(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "").trim();
  const inviteCode = (formData.get("invite") as string | null) || null;
  const verifyUrl = `/verify?email=${encodeURIComponent(email)}${inviteQuery(inviteCode)}`;

  if (!isSkipEmailConfirmEnabled()) {
    redirect(verifyUrl);
  }

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    redirect(`/sign-in?email=${encodeURIComponent(email)}`);
  }
  if (!sessionOwnsEmail(data.user.email, email)) {
    redirect(`${verifyUrl}&error=invalid_code`);
  }

  if (!data.user.email_confirmed_at && hasAuthAdminKey()) {
    await confirmAuthEmail(createAuthAdminClient(), data.user.id);
  }

  const result = await completeEmailVerification(supabase, inviteCode);
  if (result.invite.attempted && !result.invite.joined && inviteCode) {
    redirect(inviteFailureLocation(inviteCode, result.invite.reason));
  }
  redirect("/onboarding");
}

export async function verifyCodeAction(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "").trim();
  const code = String(formData.get("code") ?? "").trim();
  const inviteCode = (formData.get("invite") as string | null) || null;

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });

  if (error) {
    redirect(`/verify?email=${encodeURIComponent(email)}${inviteQuery(inviteCode)}&error=invalid_code`);
  }

  const result = await completeEmailVerification(supabase, inviteCode);

  if (result.invite.attempted && !result.invite.joined && inviteCode) {
    redirect(inviteFailureLocation(inviteCode, result.invite.reason));
  }

  redirect("/onboarding");
}

export async function signInAction(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    // Same message whether the account doesn't exist or the password is
    // wrong (ticket 003: wrong password shows a neutral message).
    redirect(`/sign-in?error=invalid_credentials&email=${encodeURIComponent(email)}`);
  }

  // P0G-11: signing back in while deletion is still pending restores the
  // account automatically - show that screen instead of the usual funnel.
  const restored = await restoreAccountIfPending(supabase);
  redirect(restored ? "/account-restored" : "/onboarding");
}

export async function signOutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/welcome");
}

export async function signInWithGoogleAction(): Promise<void> {
  if (!isGoogleOAuthEnabled()) {
    redirect("/welcome?error=google_unavailable");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${await origin()}/auth/callback` },
  });

  if (error || !data.url) {
    redirect("/welcome?error=google_unavailable");
  }

  redirect(data.url);
}

export async function requestPasswordResetAction(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "").trim();

  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await origin()}/auth/callback?next=/reset-password`,
  });

  // Always the same neutral confirmation, whether or not the email has an
  // account - avoids confirming to a stranger which emails are members.
  redirect("/forgot-password?sent=1");
}

export async function resetPasswordAction(formData: FormData): Promise<void> {
  const password = String(formData.get("password") ?? "");

  if (!isValidPassword(password)) {
    redirect("/reset-password?error=weak_password");
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    redirect("/reset-password?error=link_expired");
  }

  redirect("/sign-in?reset=1");
}

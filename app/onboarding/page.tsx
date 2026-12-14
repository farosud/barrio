import { redirect } from "next/navigation";
import { AuthError, AuthShell } from "@/components/auth/auth-shell";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { ButtonLink } from "@/components/ui/button-link";
import { createClient } from "@/lib/supabase/server";
import { getProfilePrivate } from "@/lib/profile/service";
import { stepPath } from "@/lib/onboarding/steps";
import { authErrorMessage } from "@/lib/auth/messages";

// Reads the member's session and onboarding progress per request - never prerendered.
export const instant = false;

type OnboardingPageProps = {
  searchParams: Promise<{ error?: string }>;
};

/**
 * Onboarding gating: a verified member who hasn't finished onboarding
 * resumes at their saved screen (ticket 004 acceptance: "leaving
 * mid-onboarding and coming back resumes at the saved screen"); a verified
 * member who already finished goes straight to the app. An unverified
 * member can still reach this route (ticket 003: sign-in always lands
 * here), but starts the real onboarding questions only once verified -
 * until then this shows the same reminder ticket 003's placeholder did.
 *
 * `?error=` (set by lib/auth/actions.ts via inviteFailureLocation() when an
 * invite link didn't join the member - P0 gap: an inviter at their monthly
 * cap is the clearest case, "no te pudimos sumar" rather than blaming the
 * invitee) is shown once here, then the member goes on to their saved
 * step without a community - the account itself was created regardless.
 */
export default async function OnboardingPage({ searchParams }: OnboardingPageProps) {
  const { error } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();

  if (!data.user) {
    redirect("/welcome");
  }

  const { data: userRow } = await supabase
    .from("users")
    .select("email_verified_at, conduct_accepted_at, is_adult_confirmed")
    .eq("id", data.user.id)
    .single();

  if (!userRow?.email_verified_at) {
    return (
      <AuthShell title="dale, ya casi" subtitle={data.user.email ?? undefined}>
        <p className="text-body text-text-secondary">
          todavía no confirmaste tu email. confirmalo con el código de 6 dígitos que te mandamos para contarnos quién sos y
          anotarte a planes.
        </p>
        <ButtonLink href={`/verify?email=${encodeURIComponent(data.user.email ?? "")}`} variant="primary" className="w-full">
          ingresar código
        </ButtonLink>
        <SignOutButton />
      </AuthShell>
    );
  }

  // Ticket 016: same retroactive conduct gate as app/page.tsx - sign-in
  // always lands here (lib/auth/actions.ts), so this is the other place a
  // pre-existing member without an acceptance gets prompted.
  // P0 gap (spec 3.1): the same gate also holds anyone who never confirmed they
  // are 18+ (a Google sign-in never saw the sign-up checkbox).
  if (!userRow.conduct_accepted_at || !userRow.is_adult_confirmed) {
    redirect("/conducta?next=%2Fonboarding");
  }

  if (error) {
    const message = authErrorMessage(error);
    return (
      <AuthShell title="dale, ya casi" subtitle={data.user.email ?? undefined}>
        {message ? <AuthError message={message} /> : null}
        <ButtonLink href="/onboarding" variant="primary" className="w-full">
          seguir
        </ButtonLink>
      </AuthShell>
    );
  }

  const profilePrivate = await getProfilePrivate(supabase, data.user.id);
  redirect(stepPath(profilePrivate?.onboarding_step ?? "interests"));
}

import { redirect } from "next/navigation";
import { AuthError, AuthShell } from "@/components/auth/auth-shell";
import { CommunitySwitcher } from "@/components/communities/community-switcher";
import { createClient } from "@/lib/supabase/server";
import { getProfilePrivate } from "@/lib/profile/service";
import { stepPath } from "@/lib/onboarding/steps";
import { authErrorMessage } from "@/lib/auth/messages";
import { getMemberCommunities } from "@/lib/communities/service";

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
 * until then this shows the same reminder ticket 003's placeholder did,
 * plus ticket 005's community switcher and `?error=` banner.
 */
export default async function OnboardingPage({ searchParams }: OnboardingPageProps) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();

  if (!data.user) {
    redirect("/welcome");
  }

  const { data: userRow } = await supabase
    .from("users")
    .select("email_verified_at")
    .eq("id", data.user.id)
    .single();

  if (!userRow?.email_verified_at) {
    const communities = await getMemberCommunities(supabase);
    return (
      <div className="flex flex-1 flex-col">
        <CommunitySwitcher communities={communities} />
        <AuthShell title="dale, ya casi" subtitle={data.user.email ?? undefined}>
          <AuthError message={authErrorMessage(params.error)} />
          <p className="text-text-primary">
            todavía no confirmaste tu email - podés seguir mirando, pero vas a necesitar confirmarlo para contarnos
            quién sos y anotarte a planes.
          </p>
        </AuthShell>
      </div>
    );
  }

  const profilePrivate = await getProfilePrivate(supabase, data.user.id);
  redirect(stepPath(profilePrivate?.onboarding_step ?? "interests"));
}

import { redirect } from "next/navigation";
import { AuthError, AuthShell } from "@/components/auth/auth-shell";
import { CommunitySwitcher } from "@/components/communities/community-switcher";
import { createClient } from "@/lib/supabase/server";
import { authErrorMessage } from "@/lib/auth/messages";
import { getMemberCommunities } from "@/lib/communities/service";

// Reads the member's session and searchParams per request - never prerendered.
export const instant = false;

type OnboardingPageProps = {
  searchParams: Promise<{ error?: string }>;
};

// Placeholder landing spot after sign-up/sign-in/verification - ticket 004
// builds the real 9-screen onboarding. This only proves a member reaches
// an authenticated page.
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

  const communities = await getMemberCommunities(supabase);

  return (
    <div className="flex flex-1 flex-col">
      <CommunitySwitcher communities={communities} />
      <AuthShell title="dale, ya casi" subtitle={data.user.email ?? undefined}>
        <AuthError message={authErrorMessage(params.error)} />
        <p className="text-text-primary">
          {userRow?.email_verified_at
            ? "confirmaste tu email. en breve: contanos quién sos."
            : "todavía no confirmaste tu email - podés seguir mirando, pero vas a necesitar confirmarlo para anotarte a planes o proponer uno."}
        </p>
      </AuthShell>
    </div>
  );
}

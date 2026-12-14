import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { CreateCommunityWizardLoader } from "@/components/communities/create-community-wizard-loader";
import { createClient } from "@/lib/supabase/server";

// Reads the member's session and verification status per request - never prerendered.
export const instant = false;

/**
 * Ticket 017: /comunidades/nueva is for any verified, signed-in member -
 * same gating pattern as app/onboarding/page.tsx's unverified reminder,
 * not ticket 004's requireVerifiedMember() (that one also redirects a
 * finished member away, which doesn't apply here: a member who already
 * finished onboarding is exactly who should reach this page).
 */
export default async function CreateCommunityPage() {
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
    return (
      <AuthShell title="dale, ya casi" subtitle={data.user.email ?? undefined}>
        <p className="text-text-primary">todavía no confirmaste tu email - confirmalo para poder crear una comunidad.</p>
      </AuthShell>
    );
  }

  return <CreateCommunityWizardLoader />;
}

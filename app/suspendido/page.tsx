import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { createClient } from "@/lib/supabase/server";

// Reads the member's session per request - never prerendered.
export const instant = false;

/**
 * Ticket p0g-12: where lib/events/require-community-member.ts and
 * lib/onboarding/require-verified-member.ts send a platform-suspended
 * caller - "tu cuenta está suspendida", immediately, on any page those two
 * shared gates cover (almost everything past sign-in). app/page.tsx shows
 * the same message inline for the post-sign-in hub itself, matching its
 * own existing style for ticket 023's per-community suspension screen.
 */
export default async function SuspendedAccountPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    redirect("/welcome");
  }

  const { data: userRow } = await supabase
    .from("users")
    .select("platform_suspended_at")
    .eq("id", data.user.id)
    .single();

  if (!userRow?.platform_suspended_at) {
    redirect("/");
  }

  return (
    <AuthShell title="tu cuenta está suspendida" subtitle={data.user.email ?? undefined}>
      <p className="text-text-primary">
        el equipo de barrio suspendió tu cuenta. si pensás que es un error, escribinos.
      </p>
      <SignOutButton />
    </AuthShell>
  );
}

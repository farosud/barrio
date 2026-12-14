import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { NoCommunityPanel } from "@/components/communities/no-community-panel";
import { CancelAccountDeletionButton } from "@/components/account/cancel-deletion-button";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/supabase/session-user";
import { getProfilePrivate } from "@/lib/profile/service";
import { needsOnboarding } from "@/lib/onboarding/steps";
import { getMemberCommunities } from "@/lib/communities/service";
import { getMySuspensions } from "@/lib/panel/service";
import { DEFAULT_TIME_ZONE, formatDay } from "@/lib/time/zone";

// Reads the member's session and onboarding status per request - never prerendered.
export const instant = false;

/**
 * Ticket 008: the real app now lives at /c/[slug] (the weekly feed), so
 * this route is just the entry hub - a signed-in, verified member who
 * finished onboarding is sent straight to their (first, and in P0a only)
 * community's feed. An unverified member (ticket 003) still sees the same
 * reminder as before, since they have no community membership to send
 * them to yet (joining happens at email verification - lib/auth/service.ts).
 */
export default async function Home({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const supabase = await createClient();
  const user = await getSessionUser(supabase);

  if (!user) {
    redirect("/welcome");
  }

  // Everything this hub decides on is read at once (it used to be five requests in a row); the screens below
  // still come in the same order.
  const [{ data: userRow }, suspensions, profilePrivate, communities] = await Promise.all([
    supabase
      .from("users")
      .select("email_verified_at, conduct_accepted_at, is_adult_confirmed, platform_suspended_at, deletion_requested_at")
      .eq("id", user.id)
      .single(),
    getMySuspensions(supabase),
    getProfilePrivate(supabase, user.id),
    getMemberCommunities(supabase, user.id),
  ]);

  // Ticket p0g-12: a platform-wide suspension (platform_staff, spec 3.22)
  // comes before even the email-verification message - the clearest
  // possible screen, immediately, matching how ticket 023's per-community
  // suspension already works below.
  if (userRow?.platform_suspended_at) {
    return (
      <AuthShell title="tu cuenta está suspendida" subtitle={user.email ?? undefined}>
        <p className="text-text-primary">
          el equipo de barrio suspendió tu cuenta. si pensás que es un error, escribinos.
        </p>
        <SignOutButton />
      </AuthShell>
    );
  }

  // P0G-11: normally a member who requested deletion is signed out right
  // away (lib/account/actions.ts) and restored automatically on their next
  // sign-in (lib/auth/service.ts's restoreAccountIfPending). This only
  // fires for a session that stayed signed in through a deletion request
  // made elsewhere (another device or tab) - no fresh "sign-in" event ever
  // happens here to trigger the automatic restore, so this screen and its
  // explicit "cancelar eliminación" button are the only way out of it.
  if (userRow?.deletion_requested_at) {
    return (
      <AuthShell title="tu cuenta se va a borrar" subtitle={user.email ?? undefined}>
        <p className="text-text-primary">
          pediste eliminar tu cuenta. si no hacés nada, la vamos a borrar para siempre en 14 días desde que la
          pediste - podés recuperarla iniciando sesión de nuevo, o cancelarlo directamente acá.
        </p>
        <CancelAccountDeletionButton />
        <SignOutButton />
      </AuthShell>
    );
  }

  if (!userRow?.email_verified_at) {
    return (
      <AuthShell title="dale, ya casi" subtitle={user.email ?? undefined}>
        <p className="text-text-primary">
          todavía no confirmaste tu email - podés seguir mirando, pero vas a necesitar confirmarlo para anotarte a planes o
          proponer uno.
        </p>
      </AuthShell>
    );
  }

  // Ticket 023: a suspended member is outside every community until the
  // suspension ends (RLS), so say why instead of the "no community" screen.
  const firstSuspension = suspensions[0];
  if (firstSuspension) {
    const until = formatDay(firstSuspension.suspendedUntil, DEFAULT_TIME_ZONE, { day: "numeric", month: "long" });
    return (
      <AuthShell title="estás suspendido por un tiempo" subtitle={user.email ?? undefined}>
        <p className="text-text-primary">
          tu acceso a {firstSuspension.communityName} está pausado hasta el {until}. si pensás que es un error, hablá con quien organiza la comunidad.
        </p>
        <SignOutButton />
      </AuthShell>
    );
  }

  // Ticket 016: a member who joined before the sign-up conduct checkbox
  // existed (every seeded dummy account included) is prompted here, on
  // their next visit, before reaching the feed - a brand new sign-up
  // already accepted at sign-up itself (lib/auth/actions.ts), so this
  // never fires for them.
  // P0 gap (spec 3.1): same gate for anyone who never confirmed they are 18+.
  if (!userRow.conduct_accepted_at || !userRow.is_adult_confirmed) {
    redirect("/conducta?next=%2F");
  }

  if (needsOnboarding({ onboardingCompletedAt: profilePrivate?.onboarding_completed_at ?? null })) {
    redirect("/onboarding");
  }

  const firstSlug = communities[0]?.slug;
  if (firstSlug) {
    redirect(`/c/${firstSlug}`);
  }

  // Finished onboarding but joined no community yet (possible when sign-up
  // happens without an invite code) - /onboarding would just bounce them
  // straight back here (its own "done" member redirects to "/"), so this
  // has to be a screen with ways forward, not another redirect: paste an
  // invite link or code, create a community, or go to the profile.
  return (
    <AuthShell title="todavía no sos parte de ninguna comunidad" subtitle={user.email ?? undefined}>
      <NoCommunityPanel error={error === "invite_input"} />
    </AuthShell>
  );
}

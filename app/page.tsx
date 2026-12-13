import Link from "next/link";
import { redirect } from "next/navigation";
import { BottomTabBar } from "@/components/ui/bottom-tab-bar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { FrostedCard } from "@/components/ui/frosted-card";
import { ProgressBar } from "@/components/ui/progress-bar";
import { createClient } from "@/lib/supabase/server";
import { getProfilePrivate } from "@/lib/profile/service";
import { dismissSocialsNudgeAction } from "@/lib/profile/actions";
import { needsOnboarding } from "@/lib/onboarding/steps";
import { missingSocialNetworks, shouldShowSocialsNudge } from "@/lib/onboarding/completion";
import { SOCIAL_NETWORKS, type SocialNetwork } from "@/lib/onboarding/social-handles";
import { getMemberCommunities } from "@/lib/communities/service";

// Reads the member's session and onboarding status per request - never prerendered.
export const instant = false;

/**
 * Ticket 004 gating: a signed-in, verified member who hasn't finished
 * onboarding is sent there instead of the app; a finished member (or an
 * unverified one, who ticket 003 lets keep browsing) sees the app. The
 * feed itself is still ticket 001's placeholder - the real weekly feed is
 * tickets 006/008.
 */
export default async function Home() {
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

  const verified = Boolean(userRow?.email_verified_at);
  const profilePrivate = verified ? await getProfilePrivate(supabase, data.user.id) : null;

  if (verified && needsOnboarding({ onboardingCompletedAt: profilePrivate?.onboarding_completed_at ?? null })) {
    redirect("/onboarding");
  }

  const handles: Partial<Record<SocialNetwork, string | null>> = {
    x: profilePrivate?.x_handle ?? null,
    github: profilePrivate?.github_handle ?? null,
    linkedin: profilePrivate?.linkedin_handle ?? null,
  };
  const showSocialsNudge =
    verified && shouldShowSocialsNudge(handles, profilePrivate?.socials_nudge_dismissed_at ?? null);
  const missingLabels = missingSocialNetworks(handles).map(
    (network) => SOCIAL_NETWORKS.find((n) => n.id === network)?.label ?? network,
  );

  const communities = verified ? await getMemberCommunities(supabase) : [];
  const homeCommunitySlug = communities[0]?.slug;

  return (
    <div className="flex flex-1 flex-col">
      <main className="flex-1 space-y-6 px-5 pt-10 pb-6">
        <header className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="font-mono text-xs tracking-widest text-text-muted uppercase">barrio</p>
            <h1 className="text-3xl font-semibold tracking-tight lowercase">esta semana en tu comunidad</h1>
            <p className="text-text-muted">proponé un plan, sumate a uno o avisá que vas.</p>
          </div>
          <Link href="/profile" className="shrink-0 text-sm text-highlight underline">
            tu perfil
          </Link>
        </header>

        {showSocialsNudge ? (
          <FrostedCard className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold">sumá tus redes para que te conozcamos mejor</p>
              <p className="text-xs text-text-muted">
                todavía falta {missingLabels.join(", ")}. así te sugerimos mejores planes y gente afín.
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-2">
              <Link href="/profile" className="text-sm text-highlight underline">
                sumar
              </Link>
              <form action={dismissSocialsNudgeAction}>
                <button type="submit" className="text-xs text-text-muted underline">
                  cerrar
                </button>
              </form>
            </div>
          </FrostedCard>
        ) : null}

        <div className="flex gap-2">
          <Chip selected>todos</Chip>
          <Chip>esta semana</Chip>
          <Chip>para vos</Chip>
        </div>

        <Card className="space-y-3">
          <p className="text-sm text-text-muted">próximo plan</p>
          <p className="text-lg font-medium">asado de los viernes</p>
          <ProgressBar value={12} max={20} />
          <p className="text-sm text-text-muted">12 de 20 lugares ocupados</p>
        </Card>

        <FrostedCard className="space-y-2">
          <p className="text-sm text-highlight">por qué te lo mostramos</p>
          <p className="text-text-primary">va gente de tu barrio y ya confirmaron dos amigos.</p>
        </FrostedCard>

        {homeCommunitySlug ? (
          <Link href={`/c/${homeCommunitySlug}/propose`}>
            <Button variant="primary" className="w-full">
              proponé un plan
            </Button>
          </Link>
        ) : null}
      </main>

      <BottomTabBar active="semana" />
    </div>
  );
}

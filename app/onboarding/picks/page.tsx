import { OnboardingForm, OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { PickCard } from "@/components/onboarding/pick-card";
import { finishOnboardingAction } from "@/lib/onboarding/actions";
import { requireVerifiedMember } from "@/lib/onboarding/require-verified-member";
import { pickFirstWeek } from "@/lib/onboarding/picks";
import { getCommunityBySlug, getMemberCommunities } from "@/lib/communities/service";
import { listWeeklyFeed } from "@/lib/feed/service";
import { formatClock, formatDay } from "@/lib/time/zone";

// Reads the member's session, community and this week's feed per request - never prerendered.
export const instant = false;

/**
 * Spec 3.2's last screen: "3 first-week picks" pulled straight from the
 * member's own ranked weekly feed (lib/feed/service.ts's listWeeklyFeed,
 * the exact same ranking "esta semana en {comunidad}" uses - ticket 008's
 * popularity fallback already covers a member who skipped every earlier
 * screen). A member with no community yet (invite not redeemed) or no
 * upcoming plans gets the empty state and can still finish.
 */
export default async function PicksStepPage() {
  const { supabase, userId } = await requireVerifiedMember();
  const memberships = await getMemberCommunities(supabase, userId);
  const community = memberships[0] ? await getCommunityBySlug(supabase, memberships[0].slug) : null;
  const picks = community ? pickFirstWeek(await listWeeklyFeed(supabase, community.id, userId, community.timeZone)) : [];

  return (
    <OnboardingShell
      step="picks"
      title="tus primeros planes"
      subtitle={
        picks.length > 0
          ? "elegí si te sumás o no - después podés cambiar de opinión cuando quieras."
          : "ya terminaste. cuando entres a una comunidad, acá van a aparecer planes para vos."
      }
      backHref="/onboarding/review"
    >
      <OnboardingForm action={finishOnboardingAction} cta="listo">
        {picks.length === 0 ? (
          <p className="rounded-card border border-line bg-bg-card p-4 text-body text-text-sub">
            {community
              ? "todavía no hay planes para mostrarte esta semana. en cuanto se publique alguno te va a aparecer en la semana de tu comunidad."
              : "todavía no sos parte de ninguna comunidad, así que no hay planes para mostrarte. al terminar vas a poder pegar un link de invitación o crear tu comunidad."}
          </p>
        ) : (
          picks.map((event) => (
            <PickCard
              key={event.id}
              eventId={event.id}
              href={`/c/${community?.slug}/events/${event.id}`}
              title={event.title}
              reason={event.reason}
              dayLabel={formatDay(event.startAt, community!.timeZone, { weekday: "short", day: "numeric", month: "short" })}
              timeLabel={formatClock(event.startAt, community!.timeZone)}
              eventType={event.type}
              locationType={event.locationType}
            />
          ))
        )}
      </OnboardingForm>
    </OnboardingShell>
  );
}

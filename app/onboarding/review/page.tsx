import Link from "next/link";
import { OnboardingPinned, OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { ReviewChipButton } from "@/components/onboarding/review-chip";
import { continueAfterReviewAction } from "@/lib/onboarding/actions";
import { requireVerifiedMember } from "@/lib/onboarding/require-verified-member";
import { buildReviewSections } from "@/lib/onboarding/review";
import type { SocialNetwork } from "@/lib/onboarding/social-handles";
import { getProfile, getProfilePrivate } from "@/lib/profile/service";

// Reads the member's session and every saved onboarding answer per request - never prerendered.
export const instant = false;

/**
 * Spec 3.2: "after screen 9, a review card with highlighted keywords
 * ('esto entendimos de vos'), editable chips". Every chip removes on tap
 * (lib/profile/service.ts's removeOnboardingAnswer); "editar" jumps back
 * to the screen that collected it, already prefilled with whatever is
 * still saved.
 */
export default async function ReviewStepPage() {
  const { supabase, userId } = await requireVerifiedMember();
  const [profile, profilePrivate] = await Promise.all([getProfile(supabase, userId), getProfilePrivate(supabase, userId)]);

  const handles: Partial<Record<SocialNetwork, string | null>> = {
    x: profilePrivate?.x_handle ?? null,
    github: profilePrivate?.github_handle ?? null,
    linkedin: profilePrivate?.linkedin_handle ?? null,
  };

  const sections = buildReviewSections({
    displayName: profile?.display_name ?? null,
    lifeStatus: profile?.life_status ?? null,
    interests: profile?.interests ?? [],
    goalTags: profile?.goal_tags ?? [],
    planGroupSize: profilePrivate?.plan_group_size ?? null,
    planEnergy: profilePrivate?.plan_energy ?? null,
    city: profilePrivate?.city ?? null,
    zones: profilePrivate?.zones ?? [],
    availability: profilePrivate?.availability ?? {},
    archetype: profile?.archetype ?? null,
    secondaryArchetype: profile?.secondary_archetype ?? null,
    handles,
    organizeNote: profilePrivate?.organize_note ?? null,
  });
  const visibleSections = sections.filter((section) => section.chips.length > 0);

  return (
    <OnboardingShell
      step="review"
      title="esto entendimos de vos"
      subtitle="tocá una respuesta (×) para sacarla, o «editar» para cambiarla en su pregunta."
      backHref="/onboarding/organize"
    >
      <OnboardingPinned action={continueAfterReviewAction} cta="dale, seguir">
        {visibleSections.length === 0 ? (
          <p className="rounded-card border border-line bg-bg-card p-4 text-body text-text-secondary">
            no guardamos nada todavía - no hay drama, igual podés seguir y te mostramos planes populares de la comunidad.
          </p>
        ) : (
          visibleSections.map((section) => (
            <div key={section.id} className="space-y-3 border-t border-line pt-4 first:border-t-0 first:pt-0">
              <div className="flex items-center justify-between gap-2">
                <p className="text-heading">{section.title}</p>
                <Link
                  href={section.editHref}
                  className="-mr-2 inline-flex min-h-11 items-center rounded-full px-3 text-label text-text-secondary transition-colors hover:text-text-primary focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none"
                >
                  editar
                </Link>
              </div>
              <div className="flex flex-wrap gap-2.5">
                {section.chips.map((chip) => (
                  <ReviewChipButton key={`${chip.category}:${chip.value ?? chip.label}`} chip={chip} />
                ))}
              </div>
            </div>
          ))
        )}
      </OnboardingPinned>
    </OnboardingShell>
  );
}

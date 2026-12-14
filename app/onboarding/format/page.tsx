import { ChipInput } from "@/components/ui/chip-checkbox";
import { OnboardingForm, OnboardingGroup, OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { saveFormatAction } from "@/lib/onboarding/actions";
import { requireVerifiedMember } from "@/lib/onboarding/require-verified-member";
import { PLAN_ENERGY_OPTIONS, PLAN_GROUP_SIZE_OPTIONS } from "@/lib/onboarding/taxonomy";
import { getProfilePrivate } from "@/lib/profile/service";

// Reads the member's session and saved answers per request - never prerendered.
export const instant = false;

export default async function FormatStepPage() {
  const { supabase, userId } = await requireVerifiedMember();
  const profilePrivate = await getProfilePrivate(supabase, userId);

  return (
    <OnboardingShell
      step="format"
      title="¿cómo te gustan los planes?"
      subtitle="grupo y energía - así filtramos mejor lo que te mostramos. elegí una de cada una."
      backHref="/onboarding/goals"
    >
      <OnboardingForm action={saveFormatAction}>
        <OnboardingGroup label="tamaño del grupo">
          {PLAN_GROUP_SIZE_OPTIONS.map((size) => (
            <ChipInput
              key={size}
              size="lg"
              type="radio"
              name="group_size"
              value={size}
              label={size}
              defaultChecked={profilePrivate?.plan_group_size === size}
            />
          ))}
        </OnboardingGroup>
        <OnboardingGroup label="energía">
          {PLAN_ENERGY_OPTIONS.map((energy) => (
            <ChipInput
              key={energy}
              size="lg"
              type="radio"
              name="energy"
              value={energy}
              label={energy}
              defaultChecked={profilePrivate?.plan_energy === energy}
            />
          ))}
        </OnboardingGroup>
      </OnboardingForm>
    </OnboardingShell>
  );
}

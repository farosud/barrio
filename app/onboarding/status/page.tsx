import { ChipInput } from "@/components/ui/chip-checkbox";
import { OnboardingForm, OnboardingGroup, OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { saveStatusAction } from "@/lib/onboarding/actions";
import { requireVerifiedMember } from "@/lib/onboarding/require-verified-member";
import { LIFE_STATUS_OPTIONS } from "@/lib/onboarding/taxonomy";
import { getProfile } from "@/lib/profile/service";

// Reads the member's session and saved answers per request - never prerendered.
export const instant = false;

export default async function StatusStepPage() {
  const { supabase, userId } = await requireVerifiedMember();
  const profile = await getProfile(supabase, userId);

  return (
    <OnboardingShell
      step="status"
      title="¿en qué andás hoy?"
      subtitle="para sugerirte talleres, planes de carrera y gente en una onda parecida. elegí una, o seguí si no querés decirlo."
      backHref="/onboarding/name"
    >
      <OnboardingForm action={saveStatusAction}>
        <OnboardingGroup>
          {LIFE_STATUS_OPTIONS.map((status) => (
            <ChipInput
              key={status}
              size="lg"
              type="radio"
              name="status"
              value={status}
              label={status}
              defaultChecked={profile?.life_status === status}
            />
          ))}
        </OnboardingGroup>
      </OnboardingForm>
    </OnboardingShell>
  );
}

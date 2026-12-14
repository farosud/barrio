import { ChipInput } from "@/components/ui/chip-checkbox";
import { OnboardingForm, OnboardingGroup, OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { saveAvailabilityAction } from "@/lib/onboarding/actions";
import { requireVerifiedMember } from "@/lib/onboarding/require-verified-member";
import { AVAILABILITY_SLOTS } from "@/lib/onboarding/taxonomy";
import { getProfilePrivate } from "@/lib/profile/service";

// Reads the member's session and saved answers per request - never prerendered.
export const instant = false;

export default async function AvailabilityStepPage() {
  const { supabase, userId } = await requireVerifiedMember();
  const profilePrivate = await getProfilePrivate(supabase, userId);
  const selected = new Set(Object.keys(profilePrivate?.availability ?? {}).filter((slot) => profilePrivate?.availability[slot]));

  return (
    <OnboardingShell
      step="availability"
      title="¿cuándo te queda cómodo?"
      subtitle="no te mandamos planes a horarios que no podés. elegí todos los que quieras."
      backHref="/onboarding/city"
    >
      <OnboardingForm action={saveAvailabilityAction}>
        <OnboardingGroup>
          {AVAILABILITY_SLOTS.map((slot) => (
            <ChipInput
              key={slot}
              size="lg"
              type="checkbox"
              name="availability"
              value={slot}
              label={slot}
              defaultChecked={selected.has(slot)}
            />
          ))}
        </OnboardingGroup>
      </OnboardingForm>
    </OnboardingShell>
  );
}

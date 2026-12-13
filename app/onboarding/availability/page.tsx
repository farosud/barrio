import { SubmitButton } from "@/components/ui/submit-button";
import { ChipInput } from "@/components/ui/chip-checkbox";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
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
      subtitle="no te mandamos planes a horarios que no podés."
      backHref="/onboarding/city"
    >
      <form action={saveAvailabilityAction} className="space-y-6">
        <div className="flex flex-wrap gap-2">
          {AVAILABILITY_SLOTS.map((slot) => (
            <ChipInput
              key={slot}
              type="checkbox"
              name="availability"
              value={slot}
              label={slot}
              defaultChecked={selected.has(slot)}
            />
          ))}
        </div>
        <SubmitButton variant="primary" className="w-full" pendingLabel="guardando...">
          seguir
        </SubmitButton>
      </form>
    </OnboardingShell>
  );
}

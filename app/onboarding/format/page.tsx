import { SubmitButton } from "@/components/ui/submit-button";
import { ChipInput } from "@/components/ui/chip-checkbox";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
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
      subtitle="grupo y energía - así filtramos mejor lo que te mostramos."
      backHref="/onboarding/goals"
    >
      <form action={saveFormatAction} className="space-y-6">
        <div className="space-y-2">
          <p className="text-sm text-text-muted">tamaño del grupo</p>
          <div className="flex flex-wrap gap-2">
            {PLAN_GROUP_SIZE_OPTIONS.map((size) => (
              <ChipInput
                key={size}
                type="radio"
                name="group_size"
                value={size}
                label={size}
                defaultChecked={profilePrivate?.plan_group_size === size}
              />
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <p className="text-sm text-text-muted">energía</p>
          <div className="flex flex-wrap gap-2">
            {PLAN_ENERGY_OPTIONS.map((energy) => (
              <ChipInput
                key={energy}
                type="radio"
                name="energy"
                value={energy}
                label={energy}
                defaultChecked={profilePrivate?.plan_energy === energy}
              />
            ))}
          </div>
        </div>
        <SubmitButton variant="primary" className="w-full" pendingLabel="guardando...">
          seguir
        </SubmitButton>
      </form>
    </OnboardingShell>
  );
}

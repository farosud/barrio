import { SubmitButton } from "@/components/ui/submit-button";
import { ChipInput } from "@/components/ui/chip-checkbox";
import { TextField } from "@/components/ui/text-field";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { saveCityAction } from "@/lib/onboarding/actions";
import { requireVerifiedMember } from "@/lib/onboarding/require-verified-member";
import { CITIES } from "@/lib/onboarding/taxonomy";
import { getProfilePrivate } from "@/lib/profile/service";

// Reads the member's session and saved answers per request - never prerendered.
export const instant = false;

export default async function CityStepPage() {
  const { supabase, userId } = await requireVerifiedMember();
  const profilePrivate = await getProfilePrivate(supabase, userId);

  return (
    <OnboardingShell
      step="city"
      title="¿dónde andás?"
      subtitle="para mostrarte planes cerca. el barrio es opcional."
      backHref="/onboarding/interests"
    >
      <form action={saveCityAction} className="space-y-6">
        <div className="flex flex-wrap gap-2">
          {CITIES.map((city) => (
            <ChipInput
              key={city}
              type="radio"
              name="city"
              value={city}
              label={city}
              defaultChecked={profilePrivate?.city === city}
            />
          ))}
        </div>
        <TextField
          label="barrio (opcional)"
          name="barrio"
          placeholder="ej. quinta sección"
          defaultValue={profilePrivate?.zones?.[0] ?? ""}
        />
        <SubmitButton variant="primary" className="w-full" pendingLabel="guardando...">
          seguir
        </SubmitButton>
      </form>
    </OnboardingShell>
  );
}

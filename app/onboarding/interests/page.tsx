import { SubmitButton } from "@/components/ui/submit-button";
import { ChipInput } from "@/components/ui/chip-checkbox";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { saveInterestsAction } from "@/lib/onboarding/actions";
import { requireVerifiedMember } from "@/lib/onboarding/require-verified-member";
import { INTERESTS } from "@/lib/onboarding/taxonomy";
import { getProfile } from "@/lib/profile/service";

// Reads the member's session and saved answers per request - never prerendered.
export const instant = false;

export default async function InterestsStepPage() {
  const { supabase, userId } = await requireVerifiedMember();
  const profile = await getProfile(supabase, userId);
  const selected = new Set(profile?.interests ?? []);

  return (
    <OnboardingShell
      step="interests"
      title="¿qué te gusta hacer?"
      subtitle="elegí todo lo que quieras. con esto armamos tus sugerencias, y siempre te decimos por qué."
      backHref="/onboarding/status"
    >
      <form action={saveInterestsAction} className="space-y-6">
        <div className="flex flex-wrap gap-2">
          {INTERESTS.map((interest) => (
            <ChipInput
              key={interest}
              type="checkbox"
              name="interests"
              value={interest}
              label={interest}
              defaultChecked={selected.has(interest)}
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

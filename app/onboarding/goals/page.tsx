import { SubmitButton } from "@/components/ui/submit-button";
import { ChipInput } from "@/components/ui/chip-checkbox";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { saveGoalsAction } from "@/lib/onboarding/actions";
import { requireVerifiedMember } from "@/lib/onboarding/require-verified-member";
import { GOAL_TAGS } from "@/lib/onboarding/taxonomy";
import { getProfile } from "@/lib/profile/service";

// Reads the member's session and saved answers per request - never prerendered.
export const instant = false;

export default async function GoalsStepPage() {
  const { supabase, userId } = await requireVerifiedMember();
  const profile = await getProfile(supabase, userId);
  const selected = new Set(profile?.goal_tags ?? []);

  return (
    <OnboardingShell
      step="goals"
      title="¿qué querés empujar este año?"
      subtitle="elegí todo lo que quieras - con esto pesamos mejor tus sugerencias."
      backHref="/onboarding/interests"
    >
      <form action={saveGoalsAction} className="space-y-6">
        <div className="flex flex-wrap gap-2">
          {GOAL_TAGS.map((goal) => (
            <ChipInput
              key={goal}
              type="checkbox"
              name="goals"
              value={goal}
              label={goal}
              defaultChecked={selected.has(goal)}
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

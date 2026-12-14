import { SubmitButton } from "@/components/ui/submit-button";
import { TextareaField } from "@/components/ui/textarea";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { saveOrganizeAction } from "@/lib/onboarding/actions";
import { requireVerifiedMember } from "@/lib/onboarding/require-verified-member";
import { getProfilePrivate } from "@/lib/profile/service";

const MAX_ORGANIZE_NOTE_LENGTH = 1000;

// Reads the member's session and saved answers per request - never prerendered.
export const instant = false;

export default async function OrganizeStepPage() {
  const { supabase, userId } = await requireVerifiedMember();
  const profilePrivate = await getProfilePrivate(supabase, userId);

  return (
    <OnboardingShell
      step="organize"
      title="¿hay algo que te gustaría organizar vos?"
      subtitle="opcional. contanos la idea, aunque sea una línea."
      backHref="/onboarding/agent"
    >
      <form action={saveOrganizeAction} className="space-y-6">
        <TextareaField
          label="tu idea (opcional)"
          name="organize"
          rows={4}
          maxLength={MAX_ORGANIZE_NOTE_LENGTH}
          placeholder="ej. una caminata los sábados por la mañana"
          defaultValue={profilePrivate?.organize_note ?? ""}
        />
        <SubmitButton variant="primary" className="w-full" pendingLabel="guardando...">
          seguir
        </SubmitButton>
      </form>
    </OnboardingShell>
  );
}

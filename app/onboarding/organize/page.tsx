import { TextareaField } from "@/components/ui/textarea";
import { OnboardingForm, OnboardingShell } from "@/components/onboarding/onboarding-shell";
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
      subtitle="opcional. contanos la idea, aunque sea una línea. si no se te ocurre nada, seguí."
      backHref="/onboarding/agent"
      optional
    >
      <OnboardingForm action={saveOrganizeAction}>
        <TextareaField
          label="tu idea (opcional)"
          name="organize"
          rows={4}
          maxLength={MAX_ORGANIZE_NOTE_LENGTH}
          placeholder="ej. una caminata los sábados por la mañana"
          defaultValue={profilePrivate?.organize_note ?? ""}
        />
      </OnboardingForm>
    </OnboardingShell>
  );
}

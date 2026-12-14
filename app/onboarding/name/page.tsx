import { TextField } from "@/components/ui/text-field";
import { OnboardingForm, OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { saveNameAction } from "@/lib/onboarding/actions";
import { requireVerifiedMember } from "@/lib/onboarding/require-verified-member";
import { getProfile } from "@/lib/profile/service";

// Reads the member's session and saved answers per request - never prerendered.
export const instant = false;

export default async function NameStepPage() {
  const { supabase, userId } = await requireVerifiedMember();
  const profile = await getProfile(supabase, userId);

  return (
    <OnboardingShell
      step="name"
      title="¿cómo te dicen?"
      subtitle="así te van a ver en los planes. podés cambiarlo después."
      backHref={null}
    >
      <OnboardingForm action={saveNameAction}>
        <TextField
          label="nombre o apodo"
          name="display_name"
          placeholder="ej. sofi"
          defaultValue={profile?.display_name ?? ""}
          maxLength={60}
          autoComplete="nickname"
        />
      </OnboardingForm>
    </OnboardingShell>
  );
}

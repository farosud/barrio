import { SubmitButton } from "@/components/ui/submit-button";
import { TextField } from "@/components/ui/text-field";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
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
      <form action={saveNameAction} className="space-y-6">
        <TextField
          label="nombre o apodo"
          name="display_name"
          placeholder="ej. sofi"
          defaultValue={profile?.display_name ?? ""}
          maxLength={60}
        />
        <SubmitButton variant="primary" className="w-full" pendingLabel="guardando...">
          seguir
        </SubmitButton>
      </form>
    </OnboardingShell>
  );
}

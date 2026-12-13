import { SubmitButton } from "@/components/ui/submit-button";
import { FormError } from "@/components/ui/form-message";
import { TextField } from "@/components/ui/text-field";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { saveSocialsAction, skipSocialsAction } from "@/lib/onboarding/actions";
import { requireVerifiedMember } from "@/lib/onboarding/require-verified-member";
import { SOCIAL_NETWORKS, type SocialNetwork } from "@/lib/onboarding/social-handles";
import { getProfilePrivate } from "@/lib/profile/service";

// Reads the member's session, saved handles and any validation errors per request - never prerendered.
export const instant = false;

type SocialsStepPageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

const SAVED_COLUMN: Record<SocialNetwork, "linkedin_handle" | "x_handle" | "github_handle"> = {
  linkedin: "linkedin_handle",
  x: "x_handle",
  github: "github_handle",
};

export default async function SocialsStepPage({ searchParams }: SocialsStepPageProps) {
  const params = await searchParams;
  const { supabase, userId } = await requireVerifiedMember();
  const profilePrivate = await getProfilePrivate(supabase, userId);

  return (
    <OnboardingShell
      step="socials"
      title="¿dónde te encontramos?"
      subtitle="opcional: sumá tus redes para que te conozcamos mejor y te sugiramos planes y gente afín. podés poner tu usuario o el link."
      backHref="/onboarding/availability"
    >
      <form action={saveSocialsAction} className="space-y-4">
        {SOCIAL_NETWORKS.map((network) => {
          const error = params[`${network.id}_error`] ?? null;
          const value = params[network.id] ?? profilePrivate?.[SAVED_COLUMN[network.id]] ?? "";
          return (
            <div key={network.id} className="space-y-1.5">
              <TextField label={network.label} name={network.id} placeholder={network.placeholder} defaultValue={value} />
              <FormError message={error} />
            </div>
          );
        })}
        <p className="text-xs text-text-muted">
          no las publicamos ni leemos tus cuentas sin tu OK. podés cambiarlas después desde tu perfil.
        </p>
        <SubmitButton variant="primary" className="w-full" pendingLabel="guardando...">
          seguir
        </SubmitButton>
      </form>
      <form action={skipSocialsAction}>
        <SubmitButton variant="secondary" className="w-full" pendingLabel="guardando...">
          saltar por ahora
        </SubmitButton>
      </form>
    </OnboardingShell>
  );
}

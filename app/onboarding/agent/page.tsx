import Link from "next/link";
import { SubmitButton } from "@/components/ui/submit-button";
import { Chip } from "@/components/ui/chip";
import { CopyButton } from "@/components/ui/copy-button";
import { TextareaField } from "@/components/ui/textarea";
import { FormError } from "@/components/ui/form-message";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { continueAfterAgentAction, previewAgentPasteAction, skipAgentPasteAction } from "@/lib/onboarding/actions";
import { requireVerifiedMember } from "@/lib/onboarding/require-verified-member";
import { ARCHETYPES, AGENT_PROMPT, MAX_AGENT_PASTE_LENGTH } from "@/lib/onboarding/agent-paste";
import { getProfile, getProfilePrivate } from "@/lib/profile/service";

// Reads the member's session and the saved paste preview per request - never prerendered.
export const instant = false;

type AgentStepPageProps = {
  searchParams: Promise<{ saved?: string; error?: string }>;
};

export default async function AgentStepPage({ searchParams }: AgentStepPageProps) {
  const { saved, error } = await searchParams;
  const { supabase, userId } = await requireVerifiedMember();

  if (saved) {
    const profile = await getProfile(supabase, userId);
    const profilePrivate = await getProfilePrivate(supabase, userId);
    const archetype = ARCHETYPES.find((a) => a.id === profile?.archetype);
    const secondary = ARCHETYPES.find((a) => a.id === profile?.secondary_archetype);
    const preferences = profilePrivate?.preferences ?? {};
    const recognized = Boolean(archetype || secondary || preferences.groupSize || preferences.modality || preferences.formats?.length);

    return (
      <OnboardingShell
        step="agent"
        title="esto entendimos"
        subtitle="revisá el resumen antes de terminar. podés volver a pegar si algo no quedó bien."
        backHref="/onboarding/agent"
      >
        {recognized ? (
          <div className="flex flex-wrap gap-2">
            {archetype ? <Chip selected>{`arquetipo: ${archetype.label}`}</Chip> : null}
            {secondary ? <Chip selected>{`+ ${secondary.label}`}</Chip> : null}
            {preferences.groupSize ? <Chip selected>{`grupos: ${preferences.groupSize}`}</Chip> : null}
            {(preferences.formats ?? []).slice(0, 3).map((format) => (
              <Chip key={format} selected>
                {format}
              </Chip>
            ))}
            {preferences.modality ? <Chip selected>{`modalidad: ${preferences.modality}`}</Chip> : null}
          </div>
        ) : (
          <p className="text-sm text-text-muted">
            pegaste algo, pero no en el formato esperado - lo guardamos como texto. así vemos tu arquetipo: pegá la
            respuesta con el formato del prompt.
          </p>
        )}
        {profilePrivate?.agent_summary ? (
          <p className="text-sm text-text-muted">{profilePrivate.agent_summary}</p>
        ) : null}
        <form action={continueAfterAgentAction}>
          <SubmitButton variant="primary" className="w-full" pendingLabel="guardando...">
            listo, seguir
          </SubmitButton>
        </form>
        <Link href="/onboarding/agent" className="block text-center text-sm text-text-muted">
          volver a pegar
        </Link>
      </OnboardingShell>
    );
  }

  return (
    <OnboardingShell
      step="agent"
      title="¿ya le contaste a tu agente?"
      subtitle="paso opcional: pegá lo que tu propia IA sabe de vos y lo usamos en lugar de preguntarte todo."
      backHref="/onboarding/socials"
    >
      <details className="rounded-xl border border-white/10 bg-bg-sheet p-3">
        <summary className="cursor-pointer text-sm text-highlight">ver el prompt para tu agente</summary>
        <pre className="mt-3 max-h-64 overflow-y-auto font-mono text-xs leading-relaxed whitespace-pre-wrap text-text-primary">
          {AGENT_PROMPT}
        </pre>
      </details>
      <CopyButton text={AGENT_PROMPT} label="copiar prompt" copiedLabel="prompt copiado" />

      <form action={previewAgentPasteAction} className="space-y-4">
        {error === "empty" ? (
          <FormError message="no pegaste nada. pegá la respuesta de tu agente, o tocá seguir sin pegar." />
        ) : null}
        <TextareaField
          label="pegá acá la respuesta de tu agente"
          name="paste"
          rows={6}
          maxLength={MAX_AGENT_PASTE_LENGTH}
          placeholder="pegá acá la respuesta de tu agente"
        />
        <SubmitButton variant="primary" className="w-full" pendingLabel="guardando...">
          ver qué entendimos
        </SubmitButton>
      </form>
      <form action={skipAgentPasteAction}>
        <SubmitButton variant="secondary" className="w-full" pendingLabel="guardando...">
          seguir sin pegar
        </SubmitButton>
      </form>
    </OnboardingShell>
  );
}

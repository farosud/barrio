import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button-link";
import { FrostedCard } from "@/components/ui/frosted-card";
import { TextareaField } from "@/components/ui/textarea";
import { FormError } from "@/components/ui/form-message";
import { OnboardingForm, OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { PromptCard } from "@/components/onboarding/prompt-card";
import { continueAfterAgentAction, previewAgentPasteAction, skipAgentPasteAction } from "@/lib/onboarding/actions";
import { requireVerifiedMember } from "@/lib/onboarding/require-verified-member";
import { ARCHETYPES, AGENT_PROMPT, MAX_AGENT_PASTE_LENGTH } from "@/lib/onboarding/agent-paste";
import { groupSizeLabel } from "@/lib/onboarding/review";
import { getProfile, getProfilePrivate } from "@/lib/profile/service";

// Reads the member's session and the saved paste preview per request - never prerendered.
export const instant = false;

type AgentStepPageProps = {
  searchParams: Promise<{ saved?: string; error?: string }>;
};

function Mark({ children }: { children: ReactNode }) {
  return <mark>{children}</mark>;
}

export default async function AgentStepPage({ searchParams }: AgentStepPageProps) {
  const { saved, error } = await searchParams;
  const { supabase, userId } = await requireVerifiedMember();

  if (saved) {
    const profile = await getProfile(supabase, userId);
    const profilePrivate = await getProfilePrivate(supabase, userId);
    const archetype = ARCHETYPES.find((a) => a.id === profile?.archetype);
    const secondary = ARCHETYPES.find((a) => a.id === profile?.secondary_archetype);
    const preferences = profilePrivate?.preferences ?? {};
    const formats = (preferences.formats ?? []).slice(0, 3);
    const recognized = Boolean(archetype || secondary || preferences.groupSize || preferences.modality || formats.length);

    return (
      <OnboardingShell
        step="agent"
        title="esto entendimos"
        subtitle="revisá el resumen antes de seguir. si algo no quedó bien, podés volver a pegar."
        backHref="/onboarding/agent"
      >
        <OnboardingForm action={continueAfterAgentAction} cta="listo, seguir">
          {recognized ? (
            <FrostedCard className="space-y-2">
              <p className="text-heading">lo que tu agente dijo de vos…</p>
              <p className="text-body">
                {archetype ? (
                  <>
                    te leímos como <Mark>{archetype.label}</Mark>
                    {secondary ? (
                      <>
                        {" "}con algo de <Mark>{secondary.label}</Mark>
                      </>
                    ) : null}
                    .{" "}
                  </>
                ) : null}
                {preferences.groupSize ? (
                  <>
                    te van mejor los <Mark>{groupSizeLabel(preferences.groupSize)}</Mark>.{" "}
                  </>
                ) : null}
                {formats.length ? (
                  <>
                    te copan{" "}
                    {formats.map((format, index) => (
                      <span key={format}>
                        {index > 0 ? ", " : ""}
                        <Mark>{format}</Mark>
                      </span>
                    ))}
                    .{" "}
                  </>
                ) : null}
                {preferences.modality ? (
                  <>
                    en modalidad <Mark>{preferences.modality}</Mark>.
                  </>
                ) : null}
              </p>
            </FrostedCard>
          ) : (
            <p className="rounded-card border border-line bg-bg-card p-4 text-body text-text-secondary">
              lo que pegaste no tiene el formato del prompt, así que lo guardamos como texto y no pudimos sacar tu arquetipo.
              si querés, volvé a pegar la respuesta tal cual la dio tu agente.
            </p>
          )}
          {profilePrivate?.agent_summary ? <p className="text-body text-text-secondary">{profilePrivate.agent_summary}</p> : null}
          <ButtonLink href="/onboarding/agent" variant="secondary" size="md">
            volver a pegar
          </ButtonLink>
        </OnboardingForm>
      </OnboardingShell>
    );
  }

  return (
    <OnboardingShell
      step="agent"
      title="¿usás chatgpt o claude? que te presente tu agente"
      subtitle="copiá este prompt, pegalo en tu agente y traé la respuesta. no pide nombres, direcciones ni contactos."
      backHref="/onboarding/socials"
      optional
    >
      <OnboardingForm action={previewAgentPasteAction} cta="ver qué entendimos" secondary={{ label: "seguir sin pegar", action: skipAgentPasteAction }}>
        <PromptCard prompt={AGENT_PROMPT} />
        <p className="text-caption text-text-tertiary">
          esto es opcional. es un atajo para quien ya le contó todo a su agente: en vez de repetirlo a mano, lo pegás y lo
          sumamos a lo que ya contestaste. si no usás IA, tocá «seguir sin pegar».
        </p>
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
      </OnboardingForm>
    </OnboardingShell>
  );
}

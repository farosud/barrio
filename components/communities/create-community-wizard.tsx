"use client";

// Ticket 017: the create-community wizard. One client component holding
// every answer in state across all 5 steps (so "atrás" never loses what
// was typed) - same reasoning as components/events/propose-form.tsx for
// being the app's first client component in this feature, and the same
// style for the live slug check: an explicit onChange handler schedules a
// debounced call to a Server Action, never a useEffect
// (eslint-plugin-react-hooks' set-state-in-effect rule is on for this
// toolchain, see propose-form.tsx's own refreshScoutPreview for the
// precedent).
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { StickyCta } from "@/components/ui/sticky-cta";
import { FormError } from "@/components/ui/form-message";
import { TextareaField } from "@/components/ui/textarea";
import { TextField } from "@/components/ui/text-field";
import { CopyButton } from "@/components/invites/copy-button";
import { CreateCommunityShell } from "./create-community-shell";
import { CommunityPreviewCard } from "./community-preview-card";
import { checkSlugAvailabilityAction, createCommunityAction } from "@/lib/communities/create-community-actions";
import {
  MAX_ORGANIZER_INVITES,
  MIN_ORGANIZER_INVITES,
  validateNameStep,
  validateRulesStep,
  validateSlugStep,
  type CommunityAccessMode,
} from "@/lib/communities/create-community-validation";
import { PALETTE, PALETTE_KEYS, paletteGradientStyle, type PaletteKey } from "@/lib/communities/palette";
import { DEFAULT_COMMUNITY_RULES, MAX_RULES_LENGTH } from "@/lib/communities/rules-template";
import { slugify } from "@/lib/communities/slug";
import { parseWizardDraft, WIZARD_DRAFT_KEY, type WizardDraft } from "@/lib/communities/wizard-draft";

const TOTAL_STEPS = 5;

type SlugCheckState = {
  status: "idle" | "checking" | "available" | "taken" | "invalid";
  message: string | null;
};

const ACCESS_MODE_OPTIONS: { value: CommunityAccessMode; label: string; hint: string }[] = [
  { value: "public", label: "pública", hint: "cualquiera la encuentra y se suma" },
  { value: "request", label: "con solicitud", hint: "la ven todos, vos aprobás quién entra" },
  { value: "invite_only", label: "solo con invitación", hint: "entran con link o código. ideal para arrancar por olas" },
];

const ORGANIZER_INVITE_OPTIONS = Array.from(
  { length: MAX_ORGANIZER_INVITES - MIN_ORGANIZER_INVITES + 1 },
  (_, i) => MIN_ORGANIZER_INVITES + i,
);

type DoneState = {
  slug: string;
  memberInviteCode: string;
  organizerInviteCodes: string[];
};

const EMPTY_DRAFT: WizardDraft = {
  step: 1,
  name: "",
  slug: "",
  slugTouched: false,
  accentKey: PALETTE_KEYS[0],
  accessMode: "invite_only",
  organizerInvites: 0,
  rules: DEFAULT_COMMUNITY_RULES,
};

/** The draft left by a reload in this tab, if any. The wizard only renders in the browser (see the loader), so storage is readable here. */
function readDraft(): WizardDraft {
  try {
    return parseWizardDraft(window.sessionStorage.getItem(WIZARD_DRAFT_KEY), EMPTY_DRAFT) ?? EMPTY_DRAFT;
  } catch {
    return EMPTY_DRAFT;
  }
}

/** The host this page is served from (the real app URL, not a placeholder domain). */
function appHost(): string {
  return window.location.host;
}

export function CreateCommunityWizard() {
  const [initial] = useState(readDraft);
  const [step, setStep] = useState(initial.step);
  const [name, setName] = useState(initial.name);
  const [slug, setSlug] = useState(initial.slug);
  const [slugTouched, setSlugTouched] = useState(initial.slugTouched);
  const [slugCheck, setSlugCheck] = useState<SlugCheckState>({ status: "idle", message: null });
  const [accentKey, setAccentKey] = useState<PaletteKey>(initial.accentKey);
  const [accessMode, setAccessMode] = useState<CommunityAccessMode>(initial.accessMode);
  const [organizerInvites, setOrganizerInvites] = useState(initial.organizerInvites);
  const [rules, setRules] = useState(initial.rules);

  const [stepError, setStepError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [done, setDone] = useState<DoneState | null>(null);

  const slugRef = useRef(initial.slug);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep the answers in this tab's sessionStorage (an external system, so an effect is the right place) until the community is created.
  useEffect(() => {
    try {
      if (done) {
        window.sessionStorage.removeItem(WIZARD_DRAFT_KEY);
        return;
      }
      const draft: WizardDraft = { step, name, slug, slugTouched, accentKey, accessMode, organizerInvites, rules };
      window.sessionStorage.setItem(WIZARD_DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // storage can be unavailable (private mode); the wizard still works, it just forgets on reload
    }
  }, [done, step, name, slug, slugTouched, accentKey, accessMode, organizerInvites, rules]);

  // A restored slug has not been checked in this page load yet.
  useEffect(() => {
    if (initial.slug) void runSlugCheck(initial.slug);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for the restored draft only
  }, []);

  /** Checks the slug and returns the outcome, so "seguir" can wait for it instead of asking the person to retry. */
  async function runSlugCheck(value: string): Promise<SlugCheckState["status"] | "stale"> {
    const formatError = validateSlugStep(value);
    if (formatError) {
      if (slugRef.current !== value) return "stale";
      setSlugCheck({ status: "invalid", message: formatError });
      return "invalid";
    }
    setSlugCheck({ status: "checking", message: null });
    const result = await checkSlugAvailabilityAction(value);
    if (slugRef.current !== value) return "stale"; // the slug changed again while this request was in flight
    setSlugCheck(
      result.available
        ? { status: "available", message: null }
        : { status: "taken", message: "ese link ya está en uso, probá otro." },
    );
    return result.available ? "available" : "taken";
  }

  function scheduleSlugCheck(value: string) {
    slugRef.current = value;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!value) {
      setSlugCheck({ status: "idle", message: null });
      return;
    }
    debounceRef.current = setTimeout(() => void runSlugCheck(value), 400);
  }

  function handleNameChange(value: string) {
    setName(value);
    setStepError(null);
    if (!slugTouched) {
      const suggested = slugify(value);
      setSlug(suggested);
      scheduleSlugCheck(suggested);
    }
  }

  function handleSlugChange(value: string) {
    const normalized = value.toLowerCase();
    setStepError(null);
    setSlugTouched(true);
    setSlug(normalized);
    scheduleSlugCheck(normalized);
  }

  function goBack() {
    setStepError(null);
    setStep((s) => Math.max(1, s - 1));
  }

  async function handleStep1Continue() {
    const nameError = validateNameStep(name);
    if (nameError) {
      setStepError(nameError);
      return;
    }
    const slugError = validateSlugStep(slug);
    if (slugError) {
      setStepError(slugError);
      return;
    }
    if (slugCheck.status === "taken") {
      setStepError(slugCheck.message);
      return;
    }
    if (slugCheck.status !== "available") {
      // The live check has not answered yet (or was never started): run it now and go on if the link is free.
      if (debounceRef.current) clearTimeout(debounceRef.current);
      const outcome = await runSlugCheck(slug);
      if (outcome === "taken") {
        setStepError("ese link ya está en uso, probá otro.");
        return;
      }
      if (outcome !== "available") return;
    }
    setStepError(null);
    setStep(2);
  }

  function handleStep2Continue() {
    setStepError(null);
    setStep(3);
  }

  function handleStep3Continue() {
    setStepError(null);
    setStep(4);
  }

  function handleStep4Continue() {
    setStepError(null);
    setStep(5);
  }

  async function handleSubmit() {
    const rulesError = validateRulesStep(rules);
    if (rulesError) {
      setStepError(rulesError);
      return;
    }
    setStepError(null);
    setSubmitError(null);
    setSubmitting(true);

    const result = await createCommunityAction({
      name,
      slug,
      accentKey,
      accessMode,
      organizerInvites,
      rules,
    });

    setSubmitting(false);

    if (!result.ok) {
      if (result.errors.slug) {
        setStep(1);
        setStepError(result.errors.slug);
        return;
      }
      setSubmitError(result.message ?? "no pudimos crear la comunidad. probá de nuevo.");
      return;
    }

    setDone({
      slug: result.slug,
      memberInviteCode: result.memberInviteCode,
      organizerInviteCodes: result.organizerInviteCodes,
    });
  }

  if (done) {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    return (
      <div className="flex flex-1 flex-col px-[22px] pt-[max(32px,env(safe-area-inset-top))] pb-8">
        <div className="space-y-5">
          <div aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-2xl bg-success-surface text-title-detail text-success">✓</div>
          <h1 className="text-title lowercase">listo, tu comunidad está creada</h1>
          <p className="text-body text-text-secondary">compartí el link de invitación para sumar gente.</p>

          <Card className="space-y-2">
            <p className="text-label">invitación para miembros</p>
            <p className="font-mono text-caption break-all text-text-primary" data-testid="member-invite-url">
              {origin}/invite/{done.memberInviteCode}
            </p>
            <CopyButton value={`${origin}/invite/${done.memberInviteCode}`} />
          </Card>

          {done.organizerInviteCodes.length > 0 ? (
            <Card className="space-y-3">
              <p className="text-label">invitaciones para organizadores</p>
              <p className="text-caption text-text-tertiary">cada link es de un solo uso y vence en 14 días. nadie fue contactado todavía - compartilos vos.</p>
              <div className="space-y-2">
                {done.organizerInviteCodes.map((code, i) => (
                  <div key={code} className="space-y-1" data-testid="organizer-invite">
                    <span className="text-caption text-text-tertiary">organizador {i + 1}</span>
                    <p className="font-mono text-caption break-all text-text-primary">
                      {origin}/invite/{code}
                    </p>
                    <CopyButton value={`${origin}/invite/${code}`} />
                  </div>
                ))}
              </div>
            </Card>
          ) : null}

          <Link href={`/c/${done.slug}`}>
            <Button type="button" variant="primary" className="w-full">
              ver mi comunidad
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  if (step === 1) {
    return (
      <CreateCommunityShell step={1} totalSteps={TOTAL_STEPS} title="nombre y link" onBack={null}>
        <TextField label="nombre de tu comunidad" placeholder="ej. runners del bosque" value={name} onChange={(e) => handleNameChange(e.target.value)} />
        <div>
          <TextField
            label="link"
            value={slug}
            onChange={(e) => handleSlugChange(e.target.value)}
            aria-label="link de tu comunidad"
          />
          <p className="mt-1 text-caption break-all text-text-tertiary">{appHost()}/c/{slug || "..."}</p>
          {slugCheck.status === "checking" ? <p className="mt-1 text-caption text-text-tertiary">buscando...</p> : null}
          {slugCheck.status === "available" ? <p className="mt-1 text-caption text-success">disponible</p> : null}
          {slugCheck.status === "taken" ? <FormError message={slugCheck.message} /> : null}
          {slugCheck.status === "invalid" ? <FormError message={slugCheck.message} /> : null}
        </div>
        <StickyCta>
        <FormError message={stepError} />
        <Button type="button" variant="primary" className="w-full" onClick={() => void handleStep1Continue()}>
          seguir
        </Button>
        </StickyCta>
      </CreateCommunityShell>
    );
  }

  if (step === 2) {
    return (
      <CreateCommunityShell step={2} totalSteps={TOTAL_STEPS} title="portada y color" subtitle="elegí un estilo para tu comunidad." onBack={goBack}>
        <CommunityPreviewCard name={name} slug={slug} accentKey={accentKey} host={appHost()} />
        <div className="grid grid-cols-4 gap-2">
          {PALETTE_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              aria-label={PALETTE[key].label}
              aria-pressed={accentKey === key}
              onClick={() => setAccentKey(key)}
              className={`h-14 w-full rounded-2xl ${accentKey === key ? "ring-2 ring-white ring-offset-2 ring-offset-bg-base" : ""}`}
              style={paletteGradientStyle(key)}
            />
          ))}
        </div>
        <StickyCta>
        <FormError message={stepError} />
        <Button type="button" variant="primary" className="w-full" onClick={handleStep2Continue}>
          seguir
        </Button>
        </StickyCta>
      </CreateCommunityShell>
    );
  }

  if (step === 3) {
    return (
      <CreateCommunityShell step={3} totalSteps={TOTAL_STEPS} title="¿quién puede entrar?" subtitle="lo podés cambiar después." onBack={goBack}>
        <div className="flex flex-col gap-2">
          {ACCESS_MODE_OPTIONS.map((option) => (
            <Card
              key={option.value}
              className={`cursor-pointer space-y-0.5 px-4 py-3.5 ${accessMode === option.value ? "border-white/70 bg-bg-raised" : ""}`}
              onClick={() => setAccessMode(option.value)}
            >
              <p className="text-row">{option.label}</p>
              <p className="text-caption text-text-tertiary">{option.hint}</p>
            </Card>
          ))}
        </div>
        <CommunityPreviewCard name={name} slug={slug} accentKey={accentKey} host={appHost()} compact />
        <StickyCta>
        <FormError message={stepError} />
        <Button type="button" variant="primary" className="w-full" onClick={handleStep3Continue}>
          seguir
        </Button>
        </StickyCta>
      </CreateCommunityShell>
    );
  }

  if (step === 4) {
    return (
      <CreateCommunityShell step={4} totalSteps={TOTAL_STEPS} title="¿quién te ayuda a organizar?" subtitle="generamos links de un solo uso que suman como organizador. no mandamos ningún mail." onBack={goBack}>
        <div className="flex flex-wrap gap-2">
          {ORGANIZER_INVITE_OPTIONS.map((n) => (
            <Chip key={n} selected={organizerInvites === n} onClick={() => setOrganizerInvites(n)}>
              {n}
            </Chip>
          ))}
        </div>
        <p className="text-caption text-text-tertiary">
          {organizerInvites === 0
            ? "podés generar links de organizador más adelante."
            : `se generan ${organizerInvites} link${organizerInvites > 1 ? "s" : ""} de un solo uso, listos para compartir.`}
        </p>
        <StickyCta>
        <FormError message={stepError} />
        <Button type="button" variant="primary" className="w-full" onClick={handleStep4Continue}>
          seguir
        </Button>
        </StickyCta>
      </CreateCommunityShell>
    );
  }

  return (
    <CreateCommunityShell step={5} totalSteps={TOTAL_STEPS} title="reglas y código de conducta" subtitle="lo armamos para que lo edites como quieras." onBack={goBack}>
      <TextareaField
        label="reglas"
        value={rules}
        onChange={(e) => setRules(e.target.value.slice(0, MAX_RULES_LENGTH))}
        rows={10}
      />
      <p className="text-right text-caption text-text-tertiary">
        {rules.length} / {MAX_RULES_LENGTH}
      </p>
      <StickyCta>
      <FormError message={stepError} />
      <FormError message={submitError} />
      <Button type="button" variant="primary" className="w-full" onClick={handleSubmit} disabled={submitting}>
        {submitting ? "creando..." : "crear comunidad"}
      </Button>
      </StickyCta>
    </CreateCommunityShell>
  );
}

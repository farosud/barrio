import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { ProgressBar } from "@/components/ui/progress-bar";
import { SubmitButton } from "@/components/ui/submit-button";
import { StickyCta } from "@/components/ui/sticky-cta";
import { isOnboardingQuestionStep, stepNumber, TOTAL_ONBOARDING_STEPS, type OnboardingFlowStep } from "@/lib/onboarding/steps";

type OnboardingShellProps = {
  step: OnboardingFlowStep;
  title: string;
  subtitle?: string;
  backHref: string | null;
  /** Shows an "opcional" badge above the title. */
  optional?: boolean;
  children: ReactNode;
};

/**
 * One question per screen (mockup 02): segmented progress, "← atrás" and
 * "n de N", a big lowercase question, and the answers straight on the page -
 * no card. Pair it with <OnboardingForm> so "seguir" stays pinned to the bottom.
 */
export function OnboardingShell({ step, title, subtitle, backHref, optional = false, children }: OnboardingShellProps) {
  const number = stepNumber(step);
  const isQuestion = isOnboardingQuestionStep(step);
  return (
    <div className="flex flex-1 flex-col px-[22px] pt-[max(16px,env(safe-area-inset-top))]">
      <ProgressBar value={number} max={TOTAL_ONBOARDING_STEPS} segments />
      <div className="mt-1 flex min-h-11 items-center justify-between text-[15px] text-text-muted">
        {backHref ? (
          <Link
            href={backHref}
            className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 transition-colors hover:text-text-primary focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 12H5M11 18l-6-6 6-6" />
            </svg>
            atrás
          </Link>
        ) : (
          <span />
        )}
        <span>{isQuestion ? `${number} de ${TOTAL_ONBOARDING_STEPS}` : "último paso"}</span>
      </div>
      <header className="mt-3 space-y-3">
        {optional ? <Badge>opcional</Badge> : null}
        <h1 className={`lowercase ${title.length > 26 ? "text-title-1" : "text-display"}`}>{title}</h1>
        {subtitle ? <p className="text-body text-text-sub">{subtitle}</p> : null}
      </header>
      <div className="mt-7 flex flex-1 flex-col">{children}</div>
    </div>
  );
}

type OnboardingFormProps = {
  action: (formData: FormData) => void | Promise<void>;
  children: ReactNode;
  /** Label of the pinned button; it keeps the same accessible name the e2e flows use ("seguir"). */
  cta?: string;
  /** A second, quieter action under the main one (saltar por ahora, seguir sin pegar). Submits this same form to its own action. */
  secondary?: { label: string; action: (formData: FormData) => void | Promise<void> };
};

function PrimaryCta({ cta }: { cta: string }) {
  return (
    <SubmitButton variant="primary" className="w-full" pendingLabel="guardando...">
      {cta}
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 12h14M13 6l6 6-6 6" />
      </svg>
    </SubmitButton>
  );
}

/** The answers plus a bottom-pinned "seguir" (and an optional skip), all in one form. */
export function OnboardingForm({ action, children, cta = "seguir", secondary }: OnboardingFormProps) {
  return (
    <form action={action} className="flex flex-1 flex-col">
      <div className="space-y-7 pb-6">{children}</div>
      <StickyCta>
        <PrimaryCta cta={cta} />
        {secondary ? (
          <SubmitButton variant="tertiary" size="md" className="w-full" formAction={secondary.action} formNoValidate pendingLabel="guardando...">
            {secondary.label}
          </SubmitButton>
        ) : null}
      </StickyCta>
    </form>
  );
}

/**
 * For screens whose body contains forms of its own (the review chips each
 * post a removal): the body stays outside, only the pinned button is a form.
 */
export function OnboardingPinned({ action, cta = "seguir", children }: { action: (formData: FormData) => void | Promise<void>; cta?: string; children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <div className="space-y-7 pb-6">{children}</div>
      <StickyCta>
        <form action={action}>
          <PrimaryCta cta={cta} />
        </form>
      </StickyCta>
    </div>
  );
}

/** A small group label above a chip row ("tamaño del grupo"). */
export function OnboardingGroup({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className="space-y-3">
      {label ? <p className="text-[15px] font-semibold text-text-primary">{label}</p> : null}
      <div className="flex flex-wrap gap-2.5">{children}</div>
    </div>
  );
}

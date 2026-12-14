import type { ReactNode } from "react";
import { ProgressBar } from "@/components/ui/progress-bar";

type CreateCommunityShellProps = {
  step: number;
  totalSteps: number;
  title: string;
  subtitle?: string;
  onBack: (() => void) | null;
  /** Put a <StickyCta> with the step's button as the last child so it stays pinned above the home indicator. */
  children: ReactNode;
};

/** Same look as components/onboarding/onboarding-shell.tsx (segmented progress, atrás, big title, answers on the page) - this wizard isn't an onboarding step, so it gets its own small shell instead of importing from lib/onboarding. */
export function CreateCommunityShell({ step, totalSteps, title, subtitle, onBack, children }: CreateCommunityShellProps) {
  return (
    <div className="flex flex-1 flex-col px-[22px] pt-[max(16px,env(safe-area-inset-top))]">
      <ProgressBar value={step} max={totalSteps} segments />
      <div className="mt-1 flex min-h-11 items-center justify-between text-caption text-text-tertiary">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            aria-label="atrás"
            className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 transition-colors hover:text-text-primary focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 12H5M11 18l-6-6 6-6" />
            </svg>
            atrás
          </button>
        ) : (
          <span />
        )}
        <span>
          {step} de {totalSteps}
        </span>
      </div>
      <header className="mt-3 space-y-3">
        <h1 className={`lowercase ${title.length > 26 ? "text-title" : "text-display"}`}>{title}</h1>
        {subtitle ? <p className="text-body text-text-secondary">{subtitle}</p> : null}
      </header>
      <div className="mt-7 flex flex-1 flex-col gap-5">{children}</div>
    </div>
  );
}

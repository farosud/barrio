import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress-bar";

type CreateCommunityShellProps = {
  step: number;
  totalSteps: number;
  title: string;
  subtitle?: string;
  onBack: (() => void) | null;
  children: ReactNode;
};

/** Same look as components/onboarding/onboarding-shell.tsx (progress bar, atrás, header, card) - this wizard isn't an onboarding step, so it gets its own small shell instead of importing from lib/onboarding. */
export function CreateCommunityShell({ step, totalSteps, title, subtitle, onBack, children }: CreateCommunityShellProps) {
  return (
    <div className="flex flex-1 flex-col px-5 py-8">
      <div className="mx-auto w-full max-w-sm space-y-5">
        <ProgressBar value={step} max={totalSteps} />
        <div className="flex items-center justify-between text-sm text-text-muted">
          {onBack ? (
            <button type="button" onClick={onBack} aria-label="atrás" className="text-2xl leading-none text-text-muted">
              ←
            </button>
          ) : (
            <span aria-hidden className="text-2xl leading-none opacity-0">
              ←
            </span>
          )}
          <span>
            {step} de {totalSteps}
          </span>
        </div>
        <header className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight lowercase">{title}</h1>
          {subtitle ? <p className="text-text-muted">{subtitle}</p> : null}
        </header>
        <Card className="space-y-4">{children}</Card>
      </div>
    </div>
  );
}

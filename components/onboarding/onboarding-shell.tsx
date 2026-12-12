import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress-bar";
import { stepNumber, TOTAL_ONBOARDING_STEPS, type OnboardingQuestionStep } from "@/lib/onboarding/steps";

type OnboardingShellProps = {
  step: OnboardingQuestionStep;
  title: string;
  subtitle?: string;
  backHref: string | null;
  children: ReactNode;
};

export function OnboardingShell({ step, title, subtitle, backHref, children }: OnboardingShellProps) {
  return (
    <div className="flex flex-1 flex-col px-5 py-8">
      <div className="mx-auto w-full max-w-sm space-y-5">
        <ProgressBar value={stepNumber(step)} max={TOTAL_ONBOARDING_STEPS} />
        {backHref ? (
          <Link href={backHref} aria-label="atrás" className="inline-block text-2xl text-text-muted">
            ←
          </Link>
        ) : null}
        <header className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight lowercase">{title}</h1>
          {subtitle ? <p className="text-text-muted">{subtitle}</p> : null}
        </header>
        <Card className="space-y-4">{children}</Card>
      </div>
    </div>
  );
}

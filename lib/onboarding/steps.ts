// Ticket 004: the onboarding flow.
//
// The ticket text references "the 9 onboarding questions from spec section
// 3.2" (an external spec, not in this repo). Emi's clickable demo - the UX
// reference for this ticket - is the only concrete source for the flow and
// implements exactly five step screens with a five-segment progress bar:
// interests, city/barrio, availability, socials, and the optional agent
// paste. We matched the demo exactly rather than guessing at questions
// neither the ticket nor the demo actually show (see docs/STATUS.md,
// ticket 004 decisions).
export const ONBOARDING_STEPS = ["interests", "city", "availability", "socials", "agent"] as const;

export type OnboardingQuestionStep = (typeof ONBOARDING_STEPS)[number];
export type OnboardingStep = OnboardingQuestionStep | "done";

export const TOTAL_ONBOARDING_STEPS = ONBOARDING_STEPS.length;

/** 1-based position for the progress bar; "done" counts as fully complete. */
export function stepNumber(step: OnboardingStep): number {
  if (step === "done") return TOTAL_ONBOARDING_STEPS;
  return ONBOARDING_STEPS.indexOf(step) + 1;
}

export function stepPath(step: OnboardingStep): string {
  return step === "done" ? "/" : `/onboarding/${step}`;
}

export function nextStep(step: OnboardingQuestionStep): OnboardingStep {
  const index = ONBOARDING_STEPS.indexOf(step);
  if (index === ONBOARDING_STEPS.length - 1) return "done";
  return ONBOARDING_STEPS[index + 1];
}

/** The step to show when going "back"; null on the first screen. */
export function previousStep(step: OnboardingQuestionStep): OnboardingQuestionStep | null {
  const index = ONBOARDING_STEPS.indexOf(step);
  return index <= 0 ? null : ONBOARDING_STEPS[index - 1];
}

export function isOnboardingQuestionStep(value: string): value is OnboardingQuestionStep {
  return (ONBOARDING_STEPS as readonly string[]).includes(value);
}

/** A verified member who hasn't finished onboarding yet should land there, not in the app. */
export function needsOnboarding(member: { onboardingCompletedAt: string | null }): boolean {
  return member.onboardingCompletedAt === null;
}

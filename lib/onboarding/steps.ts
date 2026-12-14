// Ticket 004 built 5 of spec section 3.2's 9 one-question screens (Emi's
// clickable demo). This ticket (P0G-11) adds the rest - name, status,
// goals, format and organize - plus the review card and the first-week
// picks that come after screen 9, without moving the original 5 relative
// to each other (city still comes right before availability, same as
// before; agent still comes right after socials) so every already-shipped
// screen's own back-link target and resume behaviour stays identical to
// what ticket 004 shipped.
//
// ONBOARDING_STEPS is the one place that orders the flow - Emi trims or
// reorders screens later by editing this single array, nothing else.
export const ONBOARDING_QUESTION_STEPS = [
  "name",
  "status",
  "interests",
  "goals",
  "format",
  "city",
  "availability",
  "socials",
  "agent",
  "organize",
] as const;

/** The review card and first-week picks, after the 9 question screens - not counted by the progress bar. */
export const ONBOARDING_POST_STEPS = ["review", "picks"] as const;

export const ONBOARDING_STEPS = [...ONBOARDING_QUESTION_STEPS, ...ONBOARDING_POST_STEPS] as const;

export type OnboardingQuestionStep = (typeof ONBOARDING_QUESTION_STEPS)[number];
export type OnboardingPostStep = (typeof ONBOARDING_POST_STEPS)[number];
export type OnboardingFlowStep = (typeof ONBOARDING_STEPS)[number];
export type OnboardingStep = OnboardingFlowStep | "done";

/** Only the one-question screens count toward "pregunta N de TOTAL" - review/picks show a full bar instead. */
export const TOTAL_ONBOARDING_STEPS = ONBOARDING_QUESTION_STEPS.length;

/** 1-based position for the progress bar; "done", "review" and "picks" all show a full bar. */
export function stepNumber(step: OnboardingStep): number {
  if (step === "done" || step === "review" || step === "picks") return TOTAL_ONBOARDING_STEPS;
  return ONBOARDING_QUESTION_STEPS.indexOf(step) + 1;
}

export function stepPath(step: OnboardingStep): string {
  return step === "done" ? "/" : `/onboarding/${step}`;
}

export function nextStep(step: OnboardingFlowStep): OnboardingStep {
  const index = ONBOARDING_STEPS.indexOf(step);
  if (index === ONBOARDING_STEPS.length - 1) return "done";
  return ONBOARDING_STEPS[index + 1];
}

/** The step to show when going "back"; null on the first screen. */
export function previousStep(step: OnboardingFlowStep): OnboardingFlowStep | null {
  const index = ONBOARDING_STEPS.indexOf(step);
  return index <= 0 ? null : ONBOARDING_STEPS[index - 1];
}

export function isOnboardingQuestionStep(value: string): value is OnboardingQuestionStep {
  return (ONBOARDING_QUESTION_STEPS as readonly string[]).includes(value);
}

export function isOnboardingFlowStep(value: string): value is OnboardingFlowStep {
  return (ONBOARDING_STEPS as readonly string[]).includes(value);
}

/** A verified member who hasn't finished onboarding yet should land there, not in the app. */
export function needsOnboarding(member: { onboardingCompletedAt: string | null }): boolean {
  return member.onboardingCompletedAt === null;
}

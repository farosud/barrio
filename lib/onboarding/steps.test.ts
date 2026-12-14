import { describe, expect, it } from "vitest";
import {
  isOnboardingFlowStep,
  isOnboardingQuestionStep,
  needsOnboarding,
  nextStep,
  ONBOARDING_POST_STEPS,
  ONBOARDING_QUESTION_STEPS,
  ONBOARDING_STEPS,
  previousStep,
  stepNumber,
  stepPath,
  TOTAL_ONBOARDING_STEPS,
} from "./steps";

describe("ONBOARDING_STEPS", () => {
  it("keeps ticket 004's original 5 screens in the same relative order", () => {
    const original = ["interests", "city", "availability", "socials", "agent"];
    const positions = original.map((step) => ONBOARDING_STEPS.indexOf(step as (typeof ONBOARDING_STEPS)[number]));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it("has 10 question screens and 2 post screens", () => {
    expect(ONBOARDING_QUESTION_STEPS).toHaveLength(10);
    expect(ONBOARDING_POST_STEPS).toEqual(["review", "picks"]);
    expect(TOTAL_ONBOARDING_STEPS).toBe(10);
  });
});

describe("stepNumber", () => {
  it("is 1-based across the question screens", () => {
    expect(stepNumber("name")).toBe(1);
    expect(stepNumber("status")).toBe(2);
    expect(stepNumber("organize")).toBe(10);
  });

  it("shows a full bar for review, picks and done", () => {
    expect(stepNumber("review")).toBe(TOTAL_ONBOARDING_STEPS);
    expect(stepNumber("picks")).toBe(TOTAL_ONBOARDING_STEPS);
    expect(stepNumber("done")).toBe(TOTAL_ONBOARDING_STEPS);
  });
});

describe("nextStep / previousStep", () => {
  it("walks the whole flow forward to done", () => {
    let step: (typeof ONBOARDING_STEPS)[number] = "name";
    const seen: string[] = [step];
    for (let i = 0; i < ONBOARDING_STEPS.length; i++) {
      const next = nextStep(step);
      seen.push(next);
      if (next === "done") break;
      step = next;
    }
    expect(seen).toEqual([...ONBOARDING_STEPS, "done"]);
  });

  it("walks back from the last question screen to the first", () => {
    expect(previousStep("organize")).toBe("agent");
    expect(previousStep("name")).toBeNull();
  });

  it("agent still comes right after socials and right before organize - ticket 004's placement", () => {
    expect(nextStep("socials")).toBe("agent");
    expect(nextStep("agent")).toBe("organize");
  });

  it("review comes right after organize, picks right after review, done right after picks", () => {
    expect(nextStep("organize")).toBe("review");
    expect(nextStep("review")).toBe("picks");
    expect(nextStep("picks")).toBe("done");
  });
});

describe("stepPath", () => {
  it("routes every flow step under /onboarding/<step>, and done to /", () => {
    expect(stepPath("name")).toBe("/onboarding/name");
    expect(stepPath("picks")).toBe("/onboarding/picks");
    expect(stepPath("done")).toBe("/");
  });
});

describe("isOnboardingQuestionStep / isOnboardingFlowStep", () => {
  it("accepts every question step but not review/picks/done", () => {
    expect(isOnboardingQuestionStep("interests")).toBe(true);
    expect(isOnboardingQuestionStep("review")).toBe(false);
    expect(isOnboardingQuestionStep("not_a_step")).toBe(false);
  });

  it("accepts every flow step, including review and picks", () => {
    expect(isOnboardingFlowStep("review")).toBe(true);
    expect(isOnboardingFlowStep("picks")).toBe(true);
    expect(isOnboardingFlowStep("done")).toBe(false);
  });
});

describe("needsOnboarding", () => {
  it("is true until onboarding_completed_at is set", () => {
    expect(needsOnboarding({ onboardingCompletedAt: null })).toBe(true);
    expect(needsOnboarding({ onboardingCompletedAt: "2026-12-14T00:00:00Z" })).toBe(false);
  });
});

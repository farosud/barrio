import { describe, expect, it } from "vitest";
import {
  cleanJoinText,
  isJoinOutcome,
  isRequestOutcome,
  JOIN_QUESTION_MAX,
  JOIN_TEXT_MAX,
  parseJoinDecision,
  REQUEST_OUTCOME_MESSAGES,
  REQUEST_OUTCOMES,
} from "./join-validation";

describe("cleanJoinText", () => {
  it("trims and returns null for empty or non-string input", () => {
    expect(cleanJoinText("  hola  ")).toBe("hola");
    expect(cleanJoinText("   ")).toBeNull();
    expect(cleanJoinText("")).toBeNull();
    expect(cleanJoinText(null)).toBeNull();
    expect(cleanJoinText(42)).toBeNull();
  });

  it("cuts over-long text to the limit instead of rejecting it", () => {
    expect(cleanJoinText("a".repeat(JOIN_TEXT_MAX + 50))).toHaveLength(JOIN_TEXT_MAX);
    expect(cleanJoinText("b".repeat(300), JOIN_QUESTION_MAX)).toHaveLength(JOIN_QUESTION_MAX);
  });
});

describe("request outcomes", () => {
  it("has a short message for every outcome", () => {
    for (const outcome of REQUEST_OUTCOMES) {
      expect(REQUEST_OUTCOME_MESSAGES[outcome].length).toBeGreaterThan(0);
    }
  });

  it("recognises only real outcomes", () => {
    expect(isRequestOutcome("requested")).toBe(true);
    expect(isRequestOutcome("already_pending")).toBe(true);
    expect(isRequestOutcome("nope")).toBe(false);
    expect(isRequestOutcome(undefined)).toBe(false);
    expect(isJoinOutcome("joined")).toBe(true);
    expect(isJoinOutcome("request_required")).toBe(true);
    expect(isJoinOutcome("maybe")).toBe(false);
  });
});

describe("parseJoinDecision", () => {
  it("accepts only approved or declined", () => {
    expect(parseJoinDecision("approved")).toBe("approved");
    expect(parseJoinDecision("declined")).toBe("declined");
    expect(parseJoinDecision("approve")).toBeNull();
    expect(parseJoinDecision(null)).toBeNull();
  });
});

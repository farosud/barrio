import { describe, expect, it } from "vitest";
import {
  isSafetyReportReason,
  isTrustedHostEligible,
  missingTrustedHostRules,
  wholeDaysBetween,
  type TrustedHostStats,
} from "./rules";

const ELIGIBLE: TrustedHostStats = {
  hostedPlans: 2,
  responses: 6,
  averageHostRating: 4.0,
  daysInCommunity: 30,
  upheldReports: 0,
  wasDemoted: false,
};

describe("trusted host eligibility (ticket 026)", () => {
  it("is eligible exactly on every boundary", () => {
    expect(isTrustedHostEligible(ELIGIBLE)).toBe(true);
    expect(missingTrustedHostRules(ELIGIBLE)).toEqual([]);
  });

  it.each([
    ["plans", { hostedPlans: 1 }],
    ["responses", { responses: 5 }],
    ["rating", { averageHostRating: 3.99 }],
    ["rating", { averageHostRating: null }],
    ["days", { daysInCommunity: 29 }],
    ["upheld_report", { upheldReports: 1 }],
    ["demoted_before", { wasDemoted: true }],
  ] as const)("misses %s", (rule, change) => {
    const stats = { ...ELIGIBLE, ...change };
    expect(isTrustedHostEligible(stats)).toBe(false);
    expect(missingTrustedHostRules(stats)).toEqual([rule]);
  });

  it("reports every missing rule at once", () => {
    expect(missingTrustedHostRules({ hostedPlans: 0, responses: 0, averageHostRating: null, daysInCommunity: 3, upheldReports: 2, wasDemoted: true })).toEqual([
      "plans",
      "responses",
      "rating",
      "days",
      "upheld_report",
      "demoted_before",
    ]);
  });

  it("counts whole days from fixed timestamps", () => {
    const joined = new Date("2026-11-13T12:00:00Z");
    expect(wholeDaysBetween(joined, new Date("2026-12-13T12:00:00Z"))).toBe(30);
    expect(wholeDaysBetween(joined, new Date("2026-12-13T11:59:59Z"))).toBe(29);
  });

  it("treats unsafe and harassment as the safety categories", () => {
    expect(isSafetyReportReason("unsafe")).toBe(true);
    expect(isSafetyReportReason("harassment")).toBe(true);
    expect(isSafetyReportReason("spam")).toBe(false);
    expect(isSafetyReportReason("misleading_plan")).toBe(false);
  });
});

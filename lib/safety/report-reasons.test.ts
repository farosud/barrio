import { describe, expect, it } from "vitest";
import { isValidReportReason, REPORT_REASON_VALUES, REPORT_REASONS } from "./report-reasons";

describe("REPORT_REASONS", () => {
  it("is exactly the five categories ticket 016 asks for", () => {
    expect(REPORT_REASON_VALUES).toEqual(["unsafe", "harassment", "misleading_plan", "spam", "other"]);
  });

  it("every category has a non-empty es-AR label", () => {
    for (const reason of REPORT_REASONS) {
      expect(reason.label.length).toBeGreaterThan(0);
    }
  });
});

describe("isValidReportReason", () => {
  it("accepts every known category", () => {
    for (const value of REPORT_REASON_VALUES) {
      expect(isValidReportReason(value)).toBe(true);
    }
  });

  it("rejects an old or made-up category", () => {
    expect(isValidReportReason("inapropiado")).toBe(false);
    expect(isValidReportReason("")).toBe(false);
  });
});

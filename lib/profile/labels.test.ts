import { describe, expect, it } from "vitest";
import { memberLabel, memberLabelWithId, nameOrNull } from "./labels";

describe("memberLabel", () => {
  it("returns the name when there is one", () => {
    expect(memberLabel("Lucía Pérez")).toBe("Lucía Pérez");
  });

  it("says sin nombre todavía for a missing or blank name", () => {
    expect(memberLabel(null)).toBe("sin nombre todavía");
    expect(memberLabel(undefined)).toBe("sin nombre todavía");
    expect(memberLabel("")).toBe("sin nombre todavía");
    expect(memberLabel("   ")).toBe("sin nombre todavía");
  });

  it("turns a blank name into null", () => {
    expect(nameOrNull("")).toBeNull();
    expect(nameOrNull("  Ana ")).toBe("Ana");
  });

  it("tells unnamed people apart by a short id", () => {
    expect(memberLabelWithId("", "a1b2c3d4-0000")).toBe("sin nombre todavía · #a1b2");
    expect(memberLabelWithId("Lucía", "a1b2c3d4-0000")).toBe("Lucía");
  });
});

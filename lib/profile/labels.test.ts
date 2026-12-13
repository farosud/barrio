import { describe, expect, it } from "vitest";
import { memberLabel } from "./labels";

describe("memberLabel", () => {
  it("returns the name when there is one", () => {
    expect(memberLabel("Lucía Pérez")).toBe("Lucía Pérez");
  });

  it("says sin nombre for a missing or blank name", () => {
    expect(memberLabel(null)).toBe("sin nombre");
    expect(memberLabel(undefined)).toBe("sin nombre");
    expect(memberLabel("")).toBe("sin nombre");
    expect(memberLabel("   ")).toBe("sin nombre");
  });
});

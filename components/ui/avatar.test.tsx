import { describe, expect, it } from "vitest";
import { gradientFor, initialsOf } from "./avatar";

describe("Avatar helpers", () => {
  it("takes up to two initials", () => {
    expect(initialsOf("sofi vera")).toBe("SV");
    expect(initialsOf("sofi")).toBe("SO");
    expect(initialsOf("  ")).toBe("?");
  });

  it("always gives the same gradient for the same seed", () => {
    expect(gradientFor("faro")).toBe(gradientFor("faro"));
  });
});

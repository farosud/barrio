import { describe, expect, it } from "vitest";
import { resolveMemberTimeZone } from "./zone";

describe("resolveMemberTimeZone", () => {
  it("falls back to the community's zone with no profile override", () => {
    expect(resolveMemberTimeZone("America/Argentina/Mendoza", null)).toBe("America/Argentina/Mendoza");
    expect(resolveMemberTimeZone("America/Argentina/Mendoza", undefined)).toBe("America/Argentina/Mendoza");
  });

  it("a blank or whitespace-only override still falls back", () => {
    expect(resolveMemberTimeZone("America/Argentina/Mendoza", "")).toBe("America/Argentina/Mendoza");
    expect(resolveMemberTimeZone("America/Argentina/Mendoza", "   ")).toBe("America/Argentina/Mendoza");
  });

  it("the profile's own zone wins when it is set", () => {
    expect(resolveMemberTimeZone("America/Argentina/Mendoza", "Europe/Madrid")).toBe("Europe/Madrid");
  });

  it("trims the override", () => {
    expect(resolveMemberTimeZone("America/Argentina/Mendoza", "  Europe/Madrid  ")).toBe("Europe/Madrid");
  });
});

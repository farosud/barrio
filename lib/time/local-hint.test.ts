import { describe, expect, it } from "vitest";
import { localTimeHint } from "./local-hint";

const MENDOZA = "America/Argentina/Mendoza";
// 22:00Z is 19:00 in Mendoza (UTC-3).
const START = "2026-12-18T22:00:00Z";

describe("localTimeHint", () => {
  it("is null for a viewer in the community's own zone", () => {
    expect(localTimeHint(START, MENDOZA, MENDOZA)).toBeNull();
  });

  it("is null for another zone with the same wall clock (Buenos Aires, UTC-3)", () => {
    expect(localTimeHint(START, MENDOZA, "America/Argentina/Buenos_Aires")).toBeNull();
  });

  it("shows the viewer's time when it differs (Madrid, UTC+1 in December)", () => {
    expect(localTimeHint(START, MENDOZA, "Europe/Madrid")).toBe("tu hora: vie, 18 dic, 23:00 (Madrid)");
  });

  it("handles a different day (Tokyo, UTC+9)", () => {
    const hint = localTimeHint(START, MENDOZA, "Asia/Tokyo");
    expect(hint).toContain("19 dic");
    expect(hint).toContain("07:00");
  });

  it("is null for an invalid date or zone", () => {
    expect(localTimeHint("not a date", MENDOZA, "Europe/Madrid")).toBeNull();
    expect(localTimeHint(START, MENDOZA, "Not/AZone")).toBeNull();
  });
});

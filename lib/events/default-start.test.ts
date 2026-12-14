import { describe, expect, it } from "vitest";
import { defaultStartAt } from "./default-start";

const MENDOZA = "America/Argentina/Mendoza";

describe("defaultStartAt", () => {
  it("is tomorrow at 20:00 in the community zone, whatever the hour is now", () => {
    // 2026-12-14 02:21 in Mendoza (UTC-3) is 05:21Z.
    expect(defaultStartAt(MENDOZA, new Date("2026-12-14T05:21:00Z"))).toBe("2026-12-15T20:00");
    // 2026-12-14 23:30 in Mendoza is 02:30Z the next UTC day: still "tomorrow" there.
    expect(defaultStartAt(MENDOZA, new Date("2026-12-15T02:30:00Z"))).toBe("2026-12-15T20:00");
  });
});

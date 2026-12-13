import { describe, expect, it } from "vitest";
import { attendancePhase, noShowMarkWindowClosesAt } from "./window";

const event = { startAt: "2026-01-01T20:00:00Z", endAt: "2026-01-01T22:00:00Z" };

describe("attendancePhase", () => {
  it("is check_in until 3h after the end, inclusive", () => {
    expect(attendancePhase(event, new Date("2026-01-01T10:00:00Z"))).toBe("check_in");
    expect(attendancePhase(event, new Date("2026-01-02T01:00:00Z"))).toBe("check_in");
  });

  it("is marking from just after check-in closes until 24h after the end, inclusive", () => {
    expect(attendancePhase(event, new Date("2026-01-02T01:00:01Z"))).toBe("marking");
    expect(attendancePhase(event, new Date("2026-01-02T22:00:00Z"))).toBe("marking");
  });

  it("is frozen after that", () => {
    expect(attendancePhase(event, new Date("2026-01-02T22:00:01Z"))).toBe("frozen");
  });

  it("defaults the end to start + 3h when there is no end time", () => {
    const open = { startAt: "2026-01-01T20:00:00Z", endAt: null };
    expect(noShowMarkWindowClosesAt(open).toISOString()).toBe("2026-01-02T23:00:00.000Z");
    expect(attendancePhase(open, new Date("2026-01-02T02:00:01Z"))).toBe("marking");
  });
});

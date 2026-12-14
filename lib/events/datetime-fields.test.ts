import { describe, expect, it } from "vitest";
import {
  addDays,
  dayShortcuts,
  defaultEnd,
  endFromTime,
  formatDateEs,
  formatLocalEs,
  joinLocal,
  splitLocal,
  timeOptions,
  timeOptionsWith,
} from "./datetime-fields";

describe("datetime-fields", () => {
  it("splits and joins the wall-clock value", () => {
    expect(splitLocal("2026-12-20T08:00")).toEqual({ date: "2026-12-20", time: "08:00" });
    expect(splitLocal("")).toEqual({ date: "", time: "" });
    expect(joinLocal("2026-12-20", "08:00")).toBe("2026-12-20T08:00");
    expect(joinLocal("2026-12-20", "")).toBe("2026-12-20T20:00");
    expect(joinLocal("", "08:00")).toBe("");
  });

  it("formats dates in Spanish, 24h", () => {
    expect(formatDateEs("2026-12-20")).toBe("dom 20 dic");
    expect(formatDateEs("2026-12-14")).toBe("lun 14 dic");
    expect(formatDateEs("nope")).toBe("");
    expect(formatLocalEs("2026-12-20T08:00")).toBe("dom 20 dic · 08:00");
    expect(formatLocalEs("2026-12-20T20:30")).toBe("dom 20 dic · 20:30");
  });

  it("adds days across months", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("lists quarter-hour slots and keeps an off-grid time", () => {
    const options = timeOptions();
    expect(options).toHaveLength(96);
    expect(options[0]).toBe("00:00");
    expect(options[95]).toBe("23:45");
    expect(timeOptionsWith("19:07")).toContain("19:07");
    expect(timeOptionsWith("19:07").indexOf("19:07")).toBe(timeOptionsWith("19:07").indexOf("19:00") + 1);
    expect(timeOptionsWith("20:00")).toHaveLength(96);
  });

  it("offers hoy, mañana and the next weekend days", () => {
    // 2026-12-14 is a Monday.
    expect(dayShortcuts("2026-12-14")).toEqual([
      { key: "hoy", label: "hoy", date: "2026-12-14" },
      { key: "manana", label: "mañana", date: "2026-12-15" },
      { key: "sáb", label: "sáb 19", date: "2026-12-19" },
      { key: "dom", label: "dom 20", date: "2026-12-20" },
    ]);
    // On a Friday, sáb is tomorrow already, so the shortcut points at the following week.
    const friday = dayShortcuts("2026-12-18");
    expect(friday[2]?.date).toBe("2026-12-26");
  });

  it("builds an end time on the same day or the next", () => {
    expect(endFromTime("2026-12-20T20:00", "22:00")).toBe("2026-12-20T22:00");
    expect(endFromTime("2026-12-20T20:00", "01:00")).toBe("2026-12-21T01:00");
    expect(endFromTime("2026-12-20T20:00", "20:00")).toBe("2026-12-21T20:00");
    expect(endFromTime("", "22:00")).toBe("");
  });

  it("suggests two hours after the start", () => {
    expect(defaultEnd("2026-12-20T20:00")).toBe("2026-12-20T22:00");
    expect(defaultEnd("2026-12-20T23:00")).toBe("2026-12-21T01:00");
    expect(defaultEnd("")).toBe("");
  });
});

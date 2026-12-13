import { describe, expect, it } from "vitest";
import { buildIcsCalendar, escapeIcsText, foldIcsLine, formatIcsDateTimeUtc, icsEventUid } from "./ics";

describe("escapeIcsText", () => {
  it("escapes backslash, semicolon, comma and newlines per RFC 5545", () => {
    expect(escapeIcsText("a;b,c\\d\ne")).toBe("a\\;b\\,c\\\\d\\ne");
  });

  it("escapes a windows-style newline the same as a unix one", () => {
    expect(escapeIcsText("linea uno\r\nlinea dos")).toBe("linea uno\\nlinea dos");
  });

  it("leaves plain text alone", () => {
    expect(escapeIcsText("asado en lo de javi")).toBe("asado en lo de javi");
  });
});

describe("foldIcsLine", () => {
  it("leaves a short line untouched", () => {
    expect(foldIcsLine("SUMMARY:asado")).toBe("SUMMARY:asado");
  });

  it("folds a line longer than 75 octets with CRLF + a leading space", () => {
    const long = "DESCRIPTION:" + "a".repeat(100);
    const folded = foldIcsLine(long);
    const segments = folded.split("\r\n");
    expect(segments.length).toBeGreaterThan(1);
    expect(Buffer.from(segments[0], "utf8").length).toBeLessThanOrEqual(75);
    for (const segment of segments.slice(1)) {
      expect(segment.startsWith(" ")).toBe(true);
      expect(Buffer.from(segment, "utf8").length).toBeLessThanOrEqual(75);
    }
    expect(folded.replace(/\r\n /g, "")).toBe(long);
  });

  it("never splits a multi-byte utf-8 character across folded lines", () => {
    const long = "SUMMARY:" + "ñ".repeat(60);
    const folded = foldIcsLine(long);
    for (const line of folded.split("\r\n")) {
      // Buffer.from(...).toString("utf8") would silently replace a split
      // multi-byte char with U+FFFD - this proves no splitting happened.
      expect(line.includes("�")).toBe(false);
    }
  });
});

describe("formatIcsDateTimeUtc", () => {
  it("formats an ISO instant as YYYYMMDDTHHMMSSZ in UTC", () => {
    expect(formatIcsDateTimeUtc("2026-12-20T15:30:00.000Z")).toBe("20261220T153000Z");
  });

  it("converts a non-UTC offset to UTC before formatting", () => {
    // 18:00 in -03:00 is 21:00 UTC.
    expect(formatIcsDateTimeUtc("2026-12-20T18:00:00-03:00")).toBe("20261220T210000Z");
  });
});

describe("icsEventUid", () => {
  it("is stable for the same event id", () => {
    expect(icsEventUid("abc-123")).toBe(icsEventUid("abc-123"));
  });

  it("differs between events", () => {
    expect(icsEventUid("abc-123")).not.toBe(icsEventUid("def-456"));
  });
});

const BASE_EVENT = {
  id: "evt-1",
  title: "asado en lo de javi",
  startAt: "2026-12-20T18:00:00Z",
  endAt: "2026-12-20T21:00:00Z",
  now: "2026-12-13T00:00:00Z",
};

describe("buildIcsCalendar", () => {
  it("produces a VCALENDAR with the expected VEVENT fields", () => {
    const ics = buildIcsCalendar([BASE_EVENT]);
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("METHOD:PUBLISH");
    expect(ics).toContain("UID:event-evt-1@barrio.local");
    expect(ics).toContain("DTSTART:20261220T180000Z");
    expect(ics).toContain("DTEND:20261220T210000Z");
    expect(ics).toContain("SUMMARY:asado en lo de javi");
    expect(ics).toContain("STATUS:CONFIRMED");
    expect(ics).toContain("END:VCALENDAR");
    expect(ics.endsWith("\r\n")).toBe(true);
  });

  it("escapes the summary and description in the output", () => {
    const ics = buildIcsCalendar([{ ...BASE_EVENT, title: "plan; con, comas", description: "línea uno\nlínea dos" }]);
    expect(ics).toContain("SUMMARY:plan\\; con\\, comas");
    expect(ics).toContain("DESCRIPTION:línea uno\\nlínea dos");
  });

  it("includes LOCATION only when a locationLabel is given (the caller already applied visibility rules)", () => {
    const withLocation = buildIcsCalendar([{ ...BASE_EVENT, locationLabel: "mendoza 123" }]);
    expect(withLocation).toContain("LOCATION:mendoza 123");

    const without = buildIcsCalendar([BASE_EVENT]);
    expect(without).not.toContain("LOCATION:");
  });

  it("includes URL only when an onlineUrl is given", () => {
    const withUrl = buildIcsCalendar([{ ...BASE_EVENT, onlineUrl: "https://meet.example.test/x" }]);
    expect(withUrl).toContain("URL:https://meet.example.test/x");
  });

  it("marks a cancelled single event with METHOD:CANCEL and STATUS:CANCELLED", () => {
    const ics = buildIcsCalendar([{ ...BASE_EVENT, cancelled: true, sequence: 1 }]);
    expect(ics).toContain("METHOD:CANCEL");
    expect(ics).toContain("STATUS:CANCELLED");
    expect(ics).toContain("SEQUENCE:1");
  });

  it("keeps METHOD:PUBLISH for a multi-event feed even when one event is cancelled, relying on per-VEVENT STATUS", () => {
    const ics = buildIcsCalendar(
      [BASE_EVENT, { ...BASE_EVENT, id: "evt-2", cancelled: true }],
      { method: "PUBLISH" },
    );
    expect(ics).toContain("METHOD:PUBLISH");
    expect(ics.match(/STATUS:CANCELLED/g)?.length).toBe(1);
    expect(ics.match(/STATUS:CONFIRMED/g)?.length).toBe(1);
    expect(ics.match(/BEGIN:VEVENT/g)?.length).toBe(2);
  });

  it("includes X-WR-CALNAME when a calendar name is given", () => {
    const ics = buildIcsCalendar([BASE_EVENT], { calendarName: "tus planes en barrio" });
    expect(ics).toContain("X-WR-CALNAME:tus planes en barrio");
  });
});

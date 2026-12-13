import { describe, expect, it } from "vitest";
import { eventToCalendarInput, locationLabelForCalendar } from "./service";

const BASE = {
  id: "evt-1",
  title: "asado",
  description: null,
  locationType: "in_person" as const,
  address: "mendoza 123",
  startAt: "2026-12-20T18:00:00Z",
  endAt: null,
  status: "published" as const,
  onlineUrl: null,
};

describe("locationLabelForCalendar", () => {
  it("is 'online' for an online event regardless of address", () => {
    expect(locationLabelForCalendar({ locationType: "online", address: null })).toBe("online");
  });

  it("is the address for an in-person or hybrid event", () => {
    expect(locationLabelForCalendar({ locationType: "in_person", address: "mendoza 123" })).toBe("mendoza 123");
    expect(locationLabelForCalendar({ locationType: "hybrid", address: "mendoza 123" })).toBe("mendoza 123");
  });

  it("is null when the address was already masked (caller isn't allowed to see it)", () => {
    expect(locationLabelForCalendar({ locationType: "in_person", address: null })).toBeNull();
  });
});

describe("eventToCalendarInput", () => {
  it("defaults endAt to 3 hours after startAt when the host never set one, same as the feedback window", () => {
    const input = eventToCalendarInput(BASE);
    expect(input.endAt).toBe("2026-12-20T21:00:00.000Z");
  });

  it("uses the host's own endAt when set", () => {
    const input = eventToCalendarInput({ ...BASE, endAt: "2026-12-20T20:00:00Z" });
    expect(input.endAt).toBe("2026-12-20T20:00:00Z");
  });

  it("marks a cancelled event and carries the ics sequence through", () => {
    const input = eventToCalendarInput({ ...BASE, status: "cancelled", icsSequence: 2 });
    expect(input.cancelled).toBe(true);
    expect(input.sequence).toBe(2);
  });
});

import { describe, expect, it } from "vitest";
import { buildEmailContent, type EmailContentInput } from "./templates";
import type { NotificationType } from "./types";

const BASE: Omit<EmailContentInput, "type"> = {
  eventTitle: "asado en lo de javi",
  startAt: "2026-12-20T21:00:00Z", // 18:00 in America/Argentina/Mendoza (-03:00)
  unsubscribeUrl: "http://127.0.0.1:3000/unsubscribe?u=1&type=reminder&s=abc",
};

const TYPES: NotificationType[] = [
  "reminder_24h",
  "reminder_2h",
  "rsvp_confirmation",
  "event_changed",
  "event_cancelled",
  "feedback_request",
];

describe("buildEmailContent", () => {
  it.each(TYPES)("mentions the event title and an unsubscribe link for %s", (type) => {
    const content = buildEmailContent({ ...BASE, type });
    expect(content.subject.length).toBeGreaterThan(0);
    expect(content.text).toContain("asado en lo de javi");
    expect(content.text).toContain(BASE.unsubscribeUrl);
    expect(content.html).toContain(BASE.unsubscribeUrl);
  });

  it("formats the event time in the community's time zone (America/Argentina/Mendoza), not UTC", () => {
    // 21:00 UTC is 18:00 in America/Argentina/Mendoza (-03:00); es-AR renders that as "06:00 p. m.", not "21:00".
    const content = buildEmailContent({ ...BASE, type: "reminder_24h" });
    expect(content.text).toContain("06:00 p. m.");
    expect(content.text).not.toContain("21:00");
  });

  it("never leaks the unsubscribe link outside its own line", () => {
    const content = buildEmailContent({ ...BASE, type: "event_cancelled" });
    expect(content.text.split("\n\n")[0]).not.toContain("unsubscribe");
  });
});

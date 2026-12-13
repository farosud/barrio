import { describe, expect, it } from "vitest";
import { preferenceTypeFor } from "./types";

describe("preferenceTypeFor", () => {
  it("maps both reminder kinds to the single 'reminder' preference", () => {
    expect(preferenceTypeFor("reminder_24h")).toBe("reminder");
    expect(preferenceTypeFor("reminder_2h")).toBe("reminder");
  });

  it("maps every other notification type to its own identically-named preference", () => {
    expect(preferenceTypeFor("rsvp_confirmation")).toBe("rsvp_confirmation");
    expect(preferenceTypeFor("event_changed")).toBe("event_changed");
    expect(preferenceTypeFor("event_cancelled")).toBe("event_cancelled");
    expect(preferenceTypeFor("feedback_request")).toBe("feedback_request");
  });
});

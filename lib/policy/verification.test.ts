import { describe, expect, it } from "vitest";
import { canRsvp, getEffectiveEventPermission } from "./verification";
import type { EventType, MemberRole } from "./types";

describe("canRsvp", () => {
  it("unverified members cannot RSVP", () => {
    expect(canRsvp({ emailVerified: false })).toBe(false);
  });

  it("verified members can RSVP", () => {
    expect(canRsvp({ emailVerified: true })).toBe(true);
  });
});

describe("getEffectiveEventPermission", () => {
  const roles: MemberRole[] = ["member", "trusted_host", "organizer", "admin"];
  const eventTypes: EventType[] = [
    "casual_meetup",
    "dinner",
    "workshop",
    "home",
    "trip",
    "paid",
    "group_call",
    "podcast_live",
  ];

  it("an unverified member gets none for every role and event type", () => {
    for (const role of roles) {
      for (const eventType of eventTypes) {
        expect(getEffectiveEventPermission({ role, emailVerified: false }, eventType)).toBe("none");
      }
    }
  });

  it("a verified member gets the normal matrix outcome", () => {
    expect(getEffectiveEventPermission({ role: "member", emailVerified: true }, "casual_meetup")).toBe("publish");
    expect(getEffectiveEventPermission({ role: "member", emailVerified: true }, "workshop")).toBe("pending");
    expect(getEffectiveEventPermission({ role: "member", emailVerified: true }, "home")).toBe("none");
    expect(getEffectiveEventPermission({ role: "admin", emailVerified: true }, "trip")).toBe("publish");
  });
});

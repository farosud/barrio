import { describe, expect, it } from "vitest";
import {
  canApprove,
  canManageRole,
  canProposeEventType,
  canPublishImmediately,
  getEventPermission,
} from "./matrix";
import type { EventPermissionOutcome, EventType, MemberRole } from "./types";

const ROLES: MemberRole[] = ["member", "trusted_host", "organizer", "admin"];
const EVENT_TYPES: EventType[] = [
  "casual_meetup",
  "dinner",
  "workshop",
  "home",
  "trip",
  "paid",
  "group_call",
  "podcast_live",
];

// Every cell of the fixed default matrix, spelled out so a change to any
// one of them is a visible, reviewable diff here.
const EXPECTED: Record<MemberRole, Record<EventType, EventPermissionOutcome>> = {
  member: {
    casual_meetup: "publish",
    group_call: "publish",
    podcast_live: "pending",
    dinner: "pending",
    workshop: "pending",
    home: "none",
    trip: "none",
    paid: "none",
  },
  trusted_host: {
    casual_meetup: "publish",
    group_call: "publish",
    podcast_live: "publish",
    dinner: "publish",
    workshop: "publish",
    home: "pending",
    trip: "pending",
    paid: "none",
  },
  organizer: {
    casual_meetup: "publish",
    group_call: "publish",
    podcast_live: "publish",
    dinner: "publish",
    workshop: "publish",
    home: "publish",
    trip: "publish",
    paid: "none",
  },
  admin: {
    casual_meetup: "publish",
    group_call: "publish",
    podcast_live: "publish",
    dinner: "publish",
    workshop: "publish",
    home: "publish",
    trip: "publish",
    paid: "none",
  },
};

describe("getEventPermission", () => {
  for (const role of ROLES) {
    for (const eventType of EVENT_TYPES) {
      it(`${role} x ${eventType} -> ${EXPECTED[role][eventType]}`, () => {
        expect(getEventPermission(role, eventType)).toBe(EXPECTED[role][eventType]);
      });
    }
  }

  it("ticket 005: members publish casual meetups now", () => {
    expect(getEventPermission("member", "casual_meetup")).toBe("publish");
  });

  it("ticket 005: members need approval for workshops and dinners", () => {
    expect(getEventPermission("member", "workshop")).toBe("pending");
    expect(getEventPermission("member", "dinner")).toBe("pending");
  });

  it("ticket 005: members cannot create paid, home or trip events", () => {
    expect(getEventPermission("member", "paid")).toBe("none");
    expect(getEventPermission("member", "home")).toBe("none");
    expect(getEventPermission("member", "trip")).toBe("none");
  });

  it("no role can self-serve paid events in P0a (payments are P2)", () => {
    for (const role of ROLES) {
      expect(getEventPermission(role, "paid")).toBe("none");
    }
  });
});

describe("canPublishImmediately / canProposeEventType", () => {
  for (const role of ROLES) {
    for (const eventType of EVENT_TYPES) {
      const outcome = EXPECTED[role][eventType];

      it(`canPublishImmediately(${role}, ${eventType}) matches the matrix`, () => {
        expect(canPublishImmediately(role, eventType)).toBe(outcome === "publish");
      });

      it(`canProposeEventType(${role}, ${eventType}) matches the matrix`, () => {
        expect(canProposeEventType(role, eventType)).toBe(outcome !== "none");
      });
    }
  }
});

describe("canApprove", () => {
  it("members and trusted hosts cannot approve", () => {
    expect(canApprove("member")).toBe(false);
    expect(canApprove("trusted_host")).toBe(false);
  });

  it("organizers and admins can approve", () => {
    expect(canApprove("organizer")).toBe(true);
    expect(canApprove("admin")).toBe(true);
  });
});

describe("canManageRole", () => {
  it("members and trusted hosts cannot manage any role", () => {
    for (const actor of ["member", "trusted_host"] as const) {
      for (const target of ROLES) {
        expect(canManageRole(actor, target)).toBe(false);
      }
    }
  });

  it("organizers manage every role below admin", () => {
    expect(canManageRole("organizer", "member")).toBe(true);
    expect(canManageRole("organizer", "trusted_host")).toBe(true);
    expect(canManageRole("organizer", "organizer")).toBe(true);
    expect(canManageRole("organizer", "admin")).toBe(false);
  });

  it("admins manage every role, including admin", () => {
    for (const target of ROLES) {
      expect(canManageRole("admin", target)).toBe(true);
    }
  });
});

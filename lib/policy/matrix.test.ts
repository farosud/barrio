import { describe, expect, it } from "vitest";
import {
  canApprove,
  canManageRole,
  canProposeEventType,
  canPublishImmediately,
  canSuggestEventType,
  getEventPermission,
  requiresSafetyChecklist,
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
    trip: "suggest",
    paid: "suggest",
  },
  trusted_host: {
    casual_meetup: "publish",
    group_call: "publish",
    podcast_live: "publish",
    dinner: "publish",
    workshop: "publish",
    home: "pending",
    trip: "pending",
    paid: "pending",
  },
  organizer: {
    casual_meetup: "publish",
    group_call: "publish",
    podcast_live: "publish",
    dinner: "publish",
    workshop: "publish",
    home: "publish",
    trip: "publish",
    paid: "publish",
  },
  admin: {
    casual_meetup: "publish",
    group_call: "publish",
    podcast_live: "publish",
    dinner: "publish",
    workshop: "publish",
    home: "publish",
    trip: "publish",
    paid: "publish",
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

  it("spec 3.5: members cannot create paid, home or trip events (paid and trip can be suggested)", () => {
    expect(canProposeEventType("member", "paid")).toBe(false);
    expect(canProposeEventType("member", "home")).toBe(false);
    expect(canProposeEventType("member", "trip")).toBe(false);
    expect(canSuggestEventType("member", "paid")).toBe(true);
    expect(canSuggestEventType("member", "trip")).toBe(true);
    expect(canSuggestEventType("member", "home")).toBe(false);
  });

  it("spec 3.5: paid needs approval for trusted hosts and publishes for organizers and admins", () => {
    expect(getEventPermission("trusted_host", "paid")).toBe("pending");
    expect(getEventPermission("organizer", "paid")).toBe("publish");
    expect(getEventPermission("admin", "paid")).toBe("publish");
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
        expect(canProposeEventType(role, eventType)).toBe(outcome === "publish" || outcome === "pending");
      });
    }
  }
});

describe("requiresSafetyChecklist (spec 3.5)", () => {
  it("home events need the checklist for every role that can propose them", () => {
    expect(requiresSafetyChecklist("member", "home")).toBe(false);
    expect(requiresSafetyChecklist("trusted_host", "home")).toBe(true);
    expect(requiresSafetyChecklist("organizer", "home")).toBe(true);
    expect(requiresSafetyChecklist("admin", "home")).toBe(true);
  });

  it("trips need the checklist except when an admin publishes", () => {
    expect(requiresSafetyChecklist("member", "trip")).toBe(false);
    expect(requiresSafetyChecklist("trusted_host", "trip")).toBe(true);
    expect(requiresSafetyChecklist("organizer", "trip")).toBe(true);
    expect(requiresSafetyChecklist("admin", "trip")).toBe(false);
  });

  it("other event types never need it", () => {
    for (const role of ROLES) {
      for (const t of ["casual_meetup", "dinner", "workshop", "paid", "group_call", "podcast_live"] as const) {
        expect(requiresSafetyChecklist(role, t)).toBe(false);
      }
    }
  });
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

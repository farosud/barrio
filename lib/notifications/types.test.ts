import { describe, expect, it } from "vitest";
import {
  IN_APP_PREFERENCE_LABELS,
  IN_APP_PREFERENCE_TYPES,
  NOTIFICATION_PREFERENCE_TYPES,
  inAppPreferenceTypeFor,
  isEmailPreferenceType,
  isInAppPreferenceType,
  preferenceTypeFor,
} from "./types";

describe("in-app preference types (ticket 021)", () => {
  it("keeps ticket 010's five email types unchanged", () => {
    expect(NOTIFICATION_PREFERENCE_TYPES).toEqual([
      "reminder",
      "rsvp_confirmation",
      "event_changed",
      "event_cancelled",
      "feedback_request",
    ]);
  });

  it("adds scout_invite, plan_decision, announcement (ticket 025), wave_open (ticket 018) and weekly_digest (P0G-13) as in-app-only types, each with a label", () => {
    expect(IN_APP_PREFERENCE_TYPES).toEqual([
      ...NOTIFICATION_PREFERENCE_TYPES,
      "scout_invite",
      "plan_decision",
      "announcement",
      "wave_open",
      "weekly_digest",
    ]);
    expect(isInAppPreferenceType("announcement")).toBe(true);
    expect(isInAppPreferenceType("wave_open")).toBe(true);
    expect(isInAppPreferenceType("weekly_digest")).toBe(true);
    expect(isEmailPreferenceType("wave_open")).toBe(false);
    expect(isEmailPreferenceType("announcement")).toBe(false);
    expect(isEmailPreferenceType("weekly_digest")).toBe(false);
    for (const type of IN_APP_PREFERENCE_TYPES) {
      expect(IN_APP_PREFERENCE_LABELS[type]).toBeTruthy();
    }
    expect(isEmailPreferenceType("scout_invite")).toBe(false);
    expect(isEmailPreferenceType("plan_decision")).toBe(false);
    expect(isEmailPreferenceType("reminder")).toBe(true);
    expect(isInAppPreferenceType("plan_decision")).toBe(true);
    expect(isInAppPreferenceType("made_up")).toBe(false);
  });

  it("maps every notice kind to the switch that hides it", () => {
    expect(inAppPreferenceTypeFor("reminder_24h")).toBe("reminder");
    expect(inAppPreferenceTypeFor("reminder_2h")).toBe("reminder");
    expect(inAppPreferenceTypeFor("plan_approved")).toBe("plan_decision");
    expect(inAppPreferenceTypeFor("plan_declined")).toBe("plan_decision");
    expect(inAppPreferenceTypeFor("plan_changes_requested")).toBe("plan_decision");
    expect(inAppPreferenceTypeFor("scout_invite")).toBe("scout_invite");
    expect(inAppPreferenceTypeFor("announcement")).toBe("announcement");
    expect(inAppPreferenceTypeFor("wave_open")).toBe("wave_open");
    expect(inAppPreferenceTypeFor("event_cancelled")).toBe("event_cancelled");
  });

  it("has no switch for a kind it doesn't know (always shown)", () => {
    expect(inAppPreferenceTypeFor("something_from_a_later_ticket")).toBeNull();
  });
});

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

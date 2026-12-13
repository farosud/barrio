import { describe, expect, it } from "vitest";
import { canSubmitFeedback, canViewFeedbackAggregate } from "./feedback";

describe("canSubmitFeedback", () => {
  it("allows a going attendee within the window who hasn't submitted yet", () => {
    expect(canSubmitFeedback({ rsvpStatus: "going", alreadySubmitted: false, windowOpen: true })).toBe(true);
  });

  it("blocks anyone who isn't going - never attended, never checked in", () => {
    expect(canSubmitFeedback({ rsvpStatus: "maybe", alreadySubmitted: false, windowOpen: true })).toBe(false);
    expect(canSubmitFeedback({ rsvpStatus: null, alreadySubmitted: false, windowOpen: true })).toBe(false);
    expect(canSubmitFeedback({ rsvpStatus: "not_going", alreadySubmitted: false, windowOpen: true })).toBe(false);
  });

  it("blocks a second submission", () => {
    expect(canSubmitFeedback({ rsvpStatus: "going", alreadySubmitted: true, windowOpen: true })).toBe(false);
  });

  it("blocks submission outside the window", () => {
    expect(canSubmitFeedback({ rsvpStatus: "going", alreadySubmitted: false, windowOpen: false })).toBe(false);
  });
});

describe("canViewFeedbackAggregate", () => {
  it("allows whoever manages the event", () => {
    expect(canViewFeedbackAggregate({ managesEvent: true })).toBe(true);
  });

  it("blocks everyone else, including the event's own attendees", () => {
    expect(canViewFeedbackAggregate({ managesEvent: false })).toBe(false);
  });
});

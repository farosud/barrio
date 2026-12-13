import { describe, expect, it } from "vitest";
import { canBlockUser, canReadOnlineUrl, canReadPrivateProfileField, canReadSocialHandle } from "./visibility";

describe("canReadOnlineUrl", () => {
  it("is readable by a member who RSVP'd going", () => {
    expect(canReadOnlineUrl({ rsvpStatus: "going", managesEvent: false })).toBe(true);
  });

  it("is readable by the host or an organizer regardless of RSVP", () => {
    expect(canReadOnlineUrl({ rsvpStatus: null, managesEvent: true })).toBe(true);
  });

  it("is not readable by a member who has not RSVP'd going", () => {
    expect(canReadOnlineUrl({ rsvpStatus: null, managesEvent: false })).toBe(false);
    expect(canReadOnlineUrl({ rsvpStatus: "maybe", managesEvent: false })).toBe(false);
    expect(canReadOnlineUrl({ rsvpStatus: "waitlist", managesEvent: false })).toBe(false);
    expect(canReadOnlineUrl({ rsvpStatus: "not_going", managesEvent: false })).toBe(false);
    expect(canReadOnlineUrl({ rsvpStatus: "cancelled", managesEvent: false })).toBe(false);
  });
});

describe("canReadSocialHandle", () => {
  it("the owner always reads their own handle", () => {
    expect(
      canReadSocialHandle({ isOwner: true, handleVisible: false, sharesCommunity: false, isBlocked: false }),
    ).toBe(true);
  });

  it("a fellow member reads a visible handle", () => {
    expect(
      canReadSocialHandle({ isOwner: false, handleVisible: true, sharesCommunity: true, isBlocked: false }),
    ).toBe(true);
  });

  it("private by default: a fellow member cannot read a handle with visibility off", () => {
    expect(
      canReadSocialHandle({ isOwner: false, handleVisible: false, sharesCommunity: true, isBlocked: false }),
    ).toBe(false);
  });

  it("a visible handle is still hidden across communities", () => {
    expect(
      canReadSocialHandle({ isOwner: false, handleVisible: true, sharesCommunity: false, isBlocked: false }),
    ).toBe(false);
  });

  it("blocks hide a handle both ways even if it is visible", () => {
    expect(
      canReadSocialHandle({ isOwner: false, handleVisible: true, sharesCommunity: true, isBlocked: true }),
    ).toBe(false);
  });
});

describe("canReadPrivateProfileField", () => {
  it("only the owner reads private profile fields", () => {
    expect(canReadPrivateProfileField({ isOwner: true })).toBe(true);
    expect(canReadPrivateProfileField({ isOwner: false })).toBe(false);
  });
});

describe("canBlockUser", () => {
  it("a member can block anyone but themself", () => {
    expect(canBlockUser({ actorId: "a", targetId: "b" })).toBe(true);
    expect(canBlockUser({ actorId: "a", targetId: "a" })).toBe(false);
  });
});

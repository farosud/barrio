import { describe, expect, it } from "vitest";
import { canManageEvent } from "./event-management";
import type { MemberRole } from "./types";

describe("canManageEvent", () => {
  it("lets the host manage their own event regardless of role", () => {
    expect(canManageEvent({ role: "member", isHost: true, isCohost: false })).toBe(true);
    expect(canManageEvent({ role: "trusted_host", isHost: true, isCohost: false })).toBe(true);
  });

  it("lets a co-host manage the event regardless of role", () => {
    expect(canManageEvent({ role: "member", isHost: false, isCohost: true })).toBe(true);
  });

  it("lets organizers and admins manage any event in their community", () => {
    expect(canManageEvent({ role: "organizer", isHost: false, isCohost: false })).toBe(true);
    expect(canManageEvent({ role: "admin", isHost: false, isCohost: false })).toBe(true);
  });

  it("blocks a plain member or trusted host who neither hosts nor co-hosts", () => {
    const notManaging: MemberRole[] = ["member", "trusted_host"];
    for (const role of notManaging) {
      expect(canManageEvent({ role, isHost: false, isCohost: false })).toBe(false);
    }
  });
});

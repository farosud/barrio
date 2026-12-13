import { describe, expect, it } from "vitest";
import { canAnnounce } from "./announcements";

describe("canAnnounce (ticket 025)", () => {
  it("lets the host announce on their own plan, whatever their role", () => {
    expect(canAnnounce({ role: "member", isHost: true, isCohost: false })).toBe(true);
    expect(canAnnounce({ role: "trusted_host", isHost: true, isCohost: false })).toBe(true);
  });

  it("lets a co-host announce", () => {
    expect(canAnnounce({ role: "member", isHost: false, isCohost: true })).toBe(true);
  });

  it("lets organizers and admins of the community announce", () => {
    expect(canAnnounce({ role: "organizer", isHost: false, isCohost: false })).toBe(true);
    expect(canAnnounce({ role: "admin", isHost: false, isCohost: false })).toBe(true);
  });

  it("refuses a plain member or trusted host who neither hosts nor co-hosts", () => {
    expect(canAnnounce({ role: "member", isHost: false, isCohost: false })).toBe(false);
    expect(canAnnounce({ role: "trusted_host", isHost: false, isCohost: false })).toBe(false);
  });
});

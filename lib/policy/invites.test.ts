import { describe, expect, it } from "vitest";
import { computeInviteQuota, inviteQuotaMessage, inviteQuotaRemaining, monthlyInviteLimit } from "./invites";

describe("invite limits per month (P0 gap, spec 3.5)", () => {
  it("members get 5, trusted hosts 20, organizers and admins unlimited", () => {
    expect(monthlyInviteLimit("member")).toBe(5);
    expect(monthlyInviteLimit("trusted_host")).toBe(20);
    expect(monthlyInviteLimit("organizer")).toBeNull();
    expect(monthlyInviteLimit("admin")).toBeNull();
  });

  it("remaining never goes negative and stays unlimited for a null cap", () => {
    expect(inviteQuotaRemaining(5, 0)).toBe(5);
    expect(inviteQuotaRemaining(5, 4)).toBe(1);
    expect(inviteQuotaRemaining(5, 5)).toBe(0);
    expect(inviteQuotaRemaining(5, 9)).toBe(0);
    expect(inviteQuotaRemaining(null, 9)).toBeNull();
  });

  it("computeInviteQuota turns off the limit when the community toggle is off, even over the normal cap", () => {
    expect(computeInviteQuota("member", false, 999)).toEqual({ enabled: false, monthlyLimit: null, used: 999, remaining: null });
    expect(computeInviteQuota("member", true, 3)).toEqual({ enabled: true, monthlyLimit: 5, used: 3, remaining: 2 });
    expect(computeInviteQuota("trusted_host", true, 20)).toEqual({ enabled: true, monthlyLimit: 20, used: 20, remaining: 0 });
    expect(computeInviteQuota("organizer", true, 1000)).toEqual({ enabled: true, monthlyLimit: null, used: 1000, remaining: null });
    expect(computeInviteQuota("admin", true, 1000)).toEqual({ enabled: true, monthlyLimit: null, used: 1000, remaining: null });
  });

  it("the invites page copy - 'te quedan N invitaciones este mes'", () => {
    expect(inviteQuotaMessage(computeInviteQuota("member", true, 0))).toBe("te quedan 5 invitaciones este mes.");
    expect(inviteQuotaMessage(computeInviteQuota("member", true, 4))).toBe("te queda 1 invitación este mes.");
    expect(inviteQuotaMessage(computeInviteQuota("member", true, 5))).toBe("llegaste al límite de invitaciones de este mes.");
    expect(inviteQuotaMessage(computeInviteQuota("organizer", true, 50))).toBe("invitaciones sin límite este mes.");
    expect(inviteQuotaMessage(computeInviteQuota("member", false, 50))).toBe("invitaciones sin límite este mes.");
  });
});

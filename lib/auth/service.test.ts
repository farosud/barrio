import { describe, expect, it } from "vitest";
import { inviteFailureLocation } from "./service";

describe("inviteFailureLocation", () => {
  it("sends a wave link back to the invite page", () => {
    expect(inviteFailureLocation("CODE", "not_open_yet")).toBe("/invite/CODE?wait=waiting");
    expect(inviteFailureLocation("CODE", "wave_closed")).toBe("/invite/CODE");
    expect(inviteFailureLocation("CODE", "wave_full")).toBe("/invite/CODE");
  });

  it("P0 gap: an inviter at their monthly cap gets its own error code, not the generic invalid-invite one", () => {
    expect(inviteFailureLocation("CODE", "inviter_capped")).toBe("/onboarding?error=invite_capped");
  });

  it("every other reason keeps the generic invalid-invite route", () => {
    expect(inviteFailureLocation("CODE", "not_found")).toBe("/onboarding?error=invite_invalid");
    expect(inviteFailureLocation("CODE", "expired")).toBe("/onboarding?error=invite_invalid");
    expect(inviteFailureLocation("CODE", "revoked")).toBe("/onboarding?error=invite_invalid");
    expect(inviteFailureLocation("CODE", "maxed_out")).toBe("/onboarding?error=invite_invalid");
  });
});

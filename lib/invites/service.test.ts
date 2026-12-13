import { describe, expect, it } from "vitest";
import { inviteStatus, inviteStatusLabel, inviteUrl } from "./service";
import type { Invite } from "./service";

const NOW = new Date("2026-12-12T12:00:00Z");

function invite(overrides: Partial<Invite> = {}): Invite {
  return {
    id: "invite-1",
    communityId: "community-1",
    code: "FAROCODE1",
    maxUses: null,
    useCount: 0,
    expiresAt: null,
    revokedAt: null,
    createdAt: "2026-12-01T00:00:00Z",
    createdBy: "user-1",
    waveId: null,
    ...overrides,
  };
}

describe("inviteStatus", () => {
  it("is active with no limits", () => {
    expect(inviteStatus(invite(), NOW)).toBe("active");
  });

  it("is revoked once revokedAt is set, even if it would otherwise be active", () => {
    expect(inviteStatus(invite({ revokedAt: "2026-12-10T00:00:00Z" }), NOW)).toBe("revoked");
  });

  it("is expired once expiresAt is in the past", () => {
    expect(inviteStatus(invite({ expiresAt: "2026-12-11T00:00:00Z" }), NOW)).toBe("expired");
  });

  it("is not expired before expiresAt", () => {
    expect(inviteStatus(invite({ expiresAt: "2026-12-13T00:00:00Z" }), NOW)).toBe("active");
  });

  it("is maxed_out once useCount reaches maxUses", () => {
    expect(inviteStatus(invite({ maxUses: 3, useCount: 3 }), NOW)).toBe("maxed_out");
    expect(inviteStatus(invite({ maxUses: 3, useCount: 2 }), NOW)).toBe("active");
  });

  it("revoked takes priority over every other status", () => {
    expect(
      inviteStatus(invite({ revokedAt: "2026-12-10T00:00:00Z", expiresAt: "2026-12-11T00:00:00Z" }), NOW),
    ).toBe("revoked");
  });
});

describe("inviteStatusLabel", () => {
  it("includes the usage count when max_uses is set", () => {
    expect(inviteStatusLabel(invite({ maxUses: 10, useCount: 3 }), NOW)).toBe("activo · 3/10 usos");
  });

  it("omits usage when max_uses is null", () => {
    expect(inviteStatusLabel(invite(), NOW)).toBe("activo");
  });
});

describe("inviteUrl", () => {
  it("joins the origin and code into an /invite/[code] link", () => {
    expect(inviteUrl("http://127.0.0.1:3000", "FAROCODE1")).toBe("http://127.0.0.1:3000/invite/FAROCODE1");
  });
});
